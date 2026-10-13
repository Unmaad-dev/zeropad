// Original bridge to the versioned interface supplied by the Windows SDK.
// No Microsoft runtime or header is vendored. The system DLL is loaded optionally.
#define NOMINMAX
#include <Windows.h>
#include <GameInput.h>
#include <SetupAPI.h>
#include <cfgmgr32.h>
#include <algorithm>
#include <cmath>
#include <cstring>
#include <cwctype>
#include <memory>
#include <set>
#include <string>
#include <vector>

struct ZpDescriptor {
    unsigned char id[32];
    char name[256];
    char path[1024];
    unsigned short vendor, product;
    unsigned char transport, rumble;
};
struct ZpReading {
    unsigned int buttons;
    float left_trigger, right_trigger, left_x, left_y, right_x, right_y;
    unsigned long long timestamp;
    int battery_percent, charging;
};
static_assert(sizeof(APP_LOCAL_DEVICE_ID) == 32, "Device ID ABI changed");
static_assert(sizeof(ZpReading) == 48, "Reading ABI changed");
static_assert(sizeof(ZpDescriptor) == 1318, "Descriptor ABI changed");

struct Runtime {
    HMODULE module = nullptr;
    IGameInput* input = nullptr;
    ~Runtime() { if (input) input->Release(); if (module) FreeLibrary(module); }
};
struct Device {
    std::shared_ptr<Runtime> runtime;
    IGameInputDevice* input = nullptr;
    ZpDescriptor descriptor{};
    bool touched = false;
    ~Device() {
        if (input) {
            if (touched) input->SetRumbleState(nullptr);
            input->Release();
        }
    }
};
struct Scan { std::vector<std::unique_ptr<Device>> devices; };

static std::wstring upper(std::wstring text) {
    for (auto& c : text) c = static_cast<wchar_t>(towupper(c));
    return text;
}
// Fail closed: device names and Xbox VID/PID are not proof of physical hardware.
// Walk all ancestors before accepting a USB/Bluetooth origin, rejecting software
// roots (including ViGEm, vJoy and other emulators), even if a child imitates USB.
static bool physical(DEVINST node, unsigned char& transport) {
    DEVINST root{};
    if (CM_Locate_DevNodeW(&root, nullptr, CM_LOCATE_DEVNODE_NORMAL) != CR_SUCCESS) return false;
    bool usb = false, bluetooth = false, reached_root = false;
    for (unsigned int depth = 0; depth < 32; ++depth) {
        wchar_t id[MAX_DEVICE_ID_LEN]{};
        if (CM_Get_Device_IDW(node, id, MAX_DEVICE_ID_LEN, 0) != CR_SUCCESS) return false;
        const auto value = upper(id);
        if (value.rfind(L"ROOT\\", 0) == 0 || value.rfind(L"SWD\\", 0) == 0 ||
            value.find(L"VIGEM") != std::wstring::npos ||
            value.find(L"VJOY") != std::wstring::npos) return false;
        usb |= value.rfind(L"USB\\", 0) == 0;
        bluetooth |= value.rfind(L"BTH", 0) == 0;
        if (node == root) { reached_root = true; break; }
        DEVINST parent{};
        if (CM_Get_Parent(&parent, node, 0) != CR_SUCCESS) return false;
        node = parent;
    }
    if (!reached_root || (!usb && !bluetooth)) return false;
    transport = bluetooth ? 2 : 1;
    return true;
}
static void copy_utf8(char* target, size_t size, const std::wstring& source) {
    const int count = WideCharToMultiByte(CP_UTF8, 0, source.c_str(), -1, nullptr, 0, nullptr, nullptr);
    if (count <= 0 || static_cast<size_t>(count) > size) return;
    WideCharToMultiByte(CP_UTF8, 0, source.c_str(), -1, target, static_cast<int>(size), nullptr, nullptr);
}
static void scan_interfaces(Scan& scan, const std::shared_ptr<Runtime>& runtime, const GUID& guid,
                            std::set<std::string>& seen) {
    const auto list = SetupDiGetClassDevsW(&guid, nullptr, nullptr, DIGCF_PRESENT | DIGCF_DEVICEINTERFACE);
    if (list == INVALID_HANDLE_VALUE) return;
    // RAII also releases the device-information set on allocation exceptions.
    struct InfoSet { HDEVINFO value; ~InfoSet(){ SetupDiDestroyDeviceInfoList(value); } } owned{list};
    for (DWORD index = 0; index < 256; ++index) {
        SP_DEVICE_INTERFACE_DATA interface_data{};
        interface_data.cbSize = sizeof(interface_data);
        if (!SetupDiEnumDeviceInterfaces(list, nullptr, &guid, index, &interface_data)) break;
        DWORD size{};
        SetupDiGetDeviceInterfaceDetailW(list, &interface_data, nullptr, 0, &size, nullptr);
        if (size < sizeof(SP_DEVICE_INTERFACE_DETAIL_DATA_W) || size > 16384) continue;
        std::vector<unsigned char> storage(size);
        auto* detail = reinterpret_cast<SP_DEVICE_INTERFACE_DETAIL_DATA_W*>(storage.data());
        detail->cbSize = sizeof(SP_DEVICE_INTERFACE_DETAIL_DATA_W);
        SP_DEVINFO_DATA info{};
        info.cbSize = sizeof(info);
        if (!SetupDiGetDeviceInterfaceDetailW(list, &interface_data, detail, size, nullptr, &info)) continue;
        unsigned char transport{};
        if (!physical(info.DevInst, transport)) continue;
        IGameInputDevice* gamepad = nullptr;
        if (FAILED(runtime->input->FindDeviceFromPlatformString(detail->DevicePath, &gamepad)) || !gamepad) continue;
        auto device = std::make_unique<Device>();
        device->runtime = runtime;
        device->input = gamepad;
        const auto* metadata = gamepad->GetDeviceInfo();
        if (!metadata || !(metadata->supportedInput & GameInputKindGamepad) ||
            (metadata->deviceFamily != GameInputFamilyXboxOne && metadata->deviceFamily != GameInputFamilyXbox360)) continue;
        const std::string key(reinterpret_cast<const char*>(&metadata->deviceId), sizeof(metadata->deviceId));
        if (!seen.insert(key).second) continue;
        std::memcpy(device->descriptor.id, &metadata->deviceId, sizeof(metadata->deviceId));
        device->descriptor.vendor = metadata->vendorId;
        device->descriptor.product = metadata->productId;
        device->descriptor.transport = transport;
        if (transport != 2 && (gamepad->GetDeviceStatus() & GameInputDeviceWireless))
            device->descriptor.transport = 3; // Wireless receiver; never label it Bluetooth.
        device->descriptor.rumble = (metadata->supportedRumbleMotors &
            (GameInputRumbleLowFrequency | GameInputRumbleHighFrequency)) != 0;
        const auto* name = metadata->displayName;
        if (name && name->data && name->sizeInBytes > 0 && name->sizeInBytes < sizeof(device->descriptor.name)) {
            std::memcpy(device->descriptor.name, name->data, name->sizeInBytes);
            device->descriptor.name[sizeof(device->descriptor.name)-1] = 0;
        } else { strcpy_s(device->descriptor.name, sizeof(device->descriptor.name), "Xbox-compatible controller"); }
        copy_utf8(device->descriptor.path, sizeof(device->descriptor.path), detail->DevicePath);
        scan.devices.push_back(std::move(device));
    }
}

extern "C" Scan* zp_gameinput_scan(int* status) noexcept {
    try {
        auto runtime = std::make_shared<Runtime>();
        runtime->module = LoadLibraryExW(L"GameInput.dll", nullptr, LOAD_LIBRARY_SEARCH_SYSTEM32);
        if (!runtime->module) { *status = static_cast<int>(HRESULT_FROM_WIN32(GetLastError())); return nullptr; }
        using Create = HRESULT(WINAPI*)(IGameInput**);
        auto create = reinterpret_cast<Create>(GetProcAddress(runtime->module, "GameInputCreate"));
        if (!create) { *status = static_cast<int>(E_NOINTERFACE); return nullptr; }
        IGameInput* candidate = nullptr;
        const auto created = create(&candidate);
        if (FAILED(created) || !candidate) { *status = static_cast<int>(created); return nullptr; }
        // Negotiate the SDK interface explicitly before calling any vtable method.
        const auto result = candidate->QueryInterface(__uuidof(IGameInput), reinterpret_cast<void**>(&runtime->input));
        candidate->Release();
        if (FAILED(result)) { *status = static_cast<int>(result); return nullptr; }
        // Background input is essential while a game has focus. The SDK's legacy
        // enum omits the documented v0 EnableBackgroundInput flag (0x40).
        runtime->input->SetFocusPolicy(static_cast<GameInputFocusPolicy>(0x40));
        // Complete initial device enumeration before matching physical PnP paths.
        // The callback retains no context or device pointers.
        GameInputCallbackToken token{};
        const auto enumerated = runtime->input->RegisterDeviceCallback(
            nullptr, GameInputKindGamepad, GameInputDeviceConnected,
            GameInputBlockingEnumeration, nullptr,
            [](GameInputCallbackToken, void*, IGameInputDevice*, uint64_t,
               GameInputDeviceStatus, GameInputDeviceStatus) {}, &token);
        if (FAILED(enumerated)) { *status = static_cast<int>(enumerated); return nullptr; }
        runtime->input->UnregisterCallback(token, UINT64_MAX);
        auto scan = std::make_unique<Scan>();
        std::set<std::string> seen;
        const GUID hid = {0x4d1e55b2,0xf16f,0x11cf,{0x88,0xcb,0x00,0x11,0x11,0x00,0x00,0x30}};
        const GUID xusb = {0xec87f1e3,0xc13b,0x4100,{0xb5,0xf7,0x8b,0x84,0xd5,0x42,0x60,0xcb}};
        const GUID gip = {0x6c53d5fd,0x6480,0x440f,{0xb6,0x18,0x47,0x64,0x67,0xc4,0x0d,0x31}};
        scan_interfaces(*scan, runtime, hid, seen);
        scan_interfaces(*scan, runtime, xusb, seen);
        scan_interfaces(*scan, runtime, gip, seen);
        *status = 0;
        return scan.release();
    } catch (...) { *status = static_cast<int>(E_OUTOFMEMORY); return nullptr; }
}
extern "C" unsigned int zp_gameinput_count(const Scan* scan) noexcept {
    return static_cast<unsigned int>(scan->devices.size());
}
extern "C" Device* zp_gameinput_take(Scan* scan, unsigned int index, ZpDescriptor* descriptor) noexcept {
    if (index >= scan->devices.size() || !scan->devices[index]) return nullptr;
    *descriptor = scan->devices[index]->descriptor;
    return scan->devices[index].release();
}
extern "C" void zp_gameinput_free_scan(Scan* scan) noexcept { delete scan; }
extern "C" void zp_gameinput_free_device(Device* device) noexcept { delete device; }
extern "C" int zp_gameinput_read(Device* device, ZpReading* output) noexcept {
    if (!(device->input->GetDeviceStatus() & GameInputDeviceConnected)) return 1;
    IGameInputReading* reading = nullptr;
    const auto result = device->runtime->input->GetCurrentReading(GameInputKindGamepad, device->input, &reading);
    if (FAILED(result) || !reading) return 2;
    GameInputGamepadState state{};
    const bool ok = reading->GetGamepadState(&state);
    const auto timestamp = reading->GetTimestamp();
    reading->Release();
    if (!ok) return 2;
    *output = {static_cast<unsigned int>(state.buttons), state.leftTrigger, state.rightTrigger,
        state.leftThumbstickX, state.leftThumbstickY, state.rightThumbstickX, state.rightThumbstickY,
        timestamp, -1, -1};
    GameInputBatteryState battery{};
    device->input->GetBatteryState(&battery);
    if (battery.status != GameInputBatteryUnknown && battery.status != GameInputBatteryNotPresent) {
        output->charging = static_cast<int>(battery.status);
        if (std::isfinite(battery.remainingCapacity) && std::isfinite(battery.fullChargeCapacity) &&
            battery.fullChargeCapacity > 0 && battery.remainingCapacity >= 0 &&
            battery.remainingCapacity <= battery.fullChargeCapacity)
            output->battery_percent = static_cast<int>(std::round(100 * battery.remainingCapacity / battery.fullChargeCapacity));
    }
    return 0;
}
extern "C" int zp_gameinput_rumble(Device* device, unsigned char large_motor, unsigned char small_motor) noexcept {
    if (!(device->input->GetDeviceStatus() & GameInputDeviceConnected)) return 1;
    GameInputRumbleParams motors{large_motor / 255.0f, small_motor / 255.0f, 0, 0};
    device->input->SetRumbleState(&motors);
    device->touched = true;
    return 0;
}
