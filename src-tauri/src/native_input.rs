//! Device-aware Xbox input through the optional system GameInput runtime.
//! Discovery happens on the background discovery worker. No slot-number guessing.
use zeropad_core::{DeviceDescriptor, FeedbackReport, InputState};
pub struct Discovery {
    pub devices: Vec<Device>,
    pub detail: String,
}
#[cfg(windows)]
mod windows {
    use super::*;
    use std::{
        ffi::{CStr, c_char, c_void},
        ptr::NonNull,
    };
    use zeropad_core::{ChargingStatus, Family, Transport, XboxReading, decode_xbox};
    #[repr(C)]
    #[derive(Default)]
    struct Reading {
        buttons: u32,
        left_trigger: f32,
        right_trigger: f32,
        left_x: f32,
        left_y: f32,
        right_x: f32,
        right_y: f32,
        timestamp: u64,
        battery_percent: i32,
        charging: i32,
    }
    #[repr(C)]
    struct Descriptor {
        id: [u8; 32],
        name: [c_char; 256],
        path: [c_char; 1024],
        vendor: u16,
        product: u16,
        transport: u8,
        rumble: u8,
    }
    unsafe extern "C" {
        fn zp_gameinput_scan(status: *mut i32) -> *mut c_void;
        fn zp_gameinput_count(scan: *const c_void) -> u32;
        fn zp_gameinput_take(
            scan: *mut c_void,
            index: u32,
            descriptor: *mut Descriptor,
        ) -> *mut c_void;
        fn zp_gameinput_free_scan(scan: *mut c_void);
        fn zp_gameinput_free_device(device: *mut c_void);
        fn zp_gameinput_read(device: *mut c_void, reading: *mut Reading) -> i32;
        fn zp_gameinput_rumble(device: *mut c_void, large: u8, small: u8) -> i32;
    }
    pub struct Device {
        handle: NonNull<c_void>,
        pub descriptor: DeviceDescriptor,
        pub hid_path: String,
        timestamp: u64,
    }
    // GameInput objects are thread-safe. Each handle has one Rust owner; the
    // bridge retains the factory and DLL until its final device is destroyed.
    unsafe impl Send for Device {}
    impl Drop for Device {
        fn drop(&mut self) {
            // SAFETY: this owned pointer was returned by take and is freed once.
            unsafe {
                zp_gameinput_free_device(self.handle.as_ptr());
            }
        }
    }
    impl Device {
        pub fn read(&mut self) -> Result<Option<(InputState, bool)>, String> {
            let mut reading = Reading::default();
            // SAFETY: both pointers are live and match the C ABI, no retention.
            match unsafe { zp_gameinput_read(self.handle.as_ptr(), &mut reading) } {
                0 => {}
                1 => return Err("Xbox-compatible controller disconnected.".into()),
                _ => return Err("Windows cannot read this Xbox-compatible controller.".into()),
            }
            let changed = self.timestamp != reading.timestamp;
            self.timestamp = reading.timestamp;
            let state = decode_xbox(XboxReading {
                buttons: reading.buttons,
                left_trigger: reading.left_trigger,
                right_trigger: reading.right_trigger,
                left_x: reading.left_x,
                left_y: reading.left_y,
                right_x: reading.right_x,
                right_y: reading.right_y,
                battery_percent: u8::try_from(reading.battery_percent).ok(),
                charging_status: match reading.charging {
                    1 => ChargingStatus::Discharging,
                    3 => ChargingStatus::Charging,
                    2 if reading.battery_percent == 100 => ChargingStatus::Full,
                    2 => ChargingStatus::NotCharging,
                    _ => ChargingStatus::Unknown,
                },
            })
            .map_err(str::to_owned)?;
            Ok(Some((state, changed)))
        }
        pub fn write(&mut self, report: FeedbackReport) -> Result<(), String> {
            if report.lightbar.is_some() {
                return Err("This controller has no configurable RGB lightbar.".into());
            }
            // SAFETY: the handle is exclusively owned by this session.
            if unsafe {
                zp_gameinput_rumble(
                    self.handle.as_ptr(),
                    report.rumble.large,
                    report.rumble.small,
                )
            } == 0
            {
                Ok(())
            } else {
                Err("Xbox-compatible controller disconnected; vibration stopped.".into())
            }
        }
    }
    pub fn discover() -> Discovery {
        let mut status = 0;
        // SAFETY: scan returns an owned bridge allocation or null and writes status.
        let Some(scan) = NonNull::new(unsafe { zp_gameinput_scan(&mut status) }) else {
            return Discovery {
                devices: vec![],
                detail: format!(
                    "Xbox input unavailable: Windows GameInput could not start (0x{:08x}). PlayStation HID input remains available.",
                    status as u32
                ),
            };
        };
        struct Scan(NonNull<c_void>);
        impl Drop for Scan {
            fn drop(&mut self) {
                unsafe {
                    zp_gameinput_free_scan(self.0.as_ptr());
                }
            }
        }
        let scan = Scan(scan);
        let mut devices = Vec::new();
        // SAFETY: scan is live until this function returns.
        for index in 0..unsafe { zp_gameinput_count(scan.0.as_ptr()) } {
            let mut native = Descriptor {
                id: [0; 32],
                name: [0; 256],
                path: [0; 1024],
                vendor: 0,
                product: 0,
                transport: 0,
                rumble: 0,
            };
            // SAFETY: this moves one device out of scan and fills the ABI descriptor.
            let Some(handle) =
                NonNull::new(unsafe { zp_gameinput_take(scan.0.as_ptr(), index, &mut native) })
            else {
                continue;
            };
            // Bridge string arrays are bounded and NUL-terminated.
            let name = unsafe { CStr::from_ptr(native.name.as_ptr()) }
                .to_string_lossy()
                .into_owned();
            let hid_path = unsafe { CStr::from_ptr(native.path.as_ptr()) }
                .to_string_lossy()
                .into_owned();
            let id = format!(
                "xinput-{}",
                native
                    .id
                    .iter()
                    .map(|b| format!("{b:02x}"))
                    .collect::<String>()
            );
            devices.push(Device {
                handle,
                hid_path,
                timestamp: 0,
                descriptor: DeviceDescriptor {
                    id,
                    name,
                    family: Family::Xbox,
                    transport: match native.transport {
                        1 => Transport::Usb,
                        2 => Transport::Bluetooth,
                        3 => Transport::Wireless,
                        _ => Transport::Unknown,
                    },
                    vendor_id: native.vendor,
                    product_id: native.product,
                    input_supported: true,
                    feedback_supported: native.rumble != 0,
                    lightbar_supported: false,
                    adapter: Some("Windows GameInput (XInput)".into()),
                },
            });
        }
        Discovery { devices, detail:"Xbox-compatible input: Windows GameInput ready. Only verified physical devices are opened.".into() }
    }
    #[cfg(test)]
    mod tests {
        #[test]
        fn bridge_abi_matches_cpp() {
            assert_eq!(std::mem::size_of::<super::Reading>(), 48);
            assert_eq!(std::mem::offset_of!(super::Reading, timestamp), 32);
            assert_eq!(std::mem::size_of::<super::Descriptor>(), 1318);
        }
        #[test]
        #[ignore = "Creates a neutral temporary ViGEm controller; requires ViGEmBus"]
        fn excludes_own_virtual_xbox_controller() {
            use zeropad_core::OutputBackend;
            let before = super::discover();
            assert!(before.detail.contains("ready"), "{}", before.detail);
            let ids: std::collections::BTreeSet<_> = before
                .devices
                .iter()
                .map(|d| d.descriptor.id.clone())
                .collect();
            let mut target = crate::output::XboxOutput::connect().expect("ViGEmBus required");
            std::thread::sleep(std::time::Duration::from_millis(200));
            for _ in 0..3 {
                let found = super::discover();
                assert!(found.detail.contains("ready"), "{}", found.detail);
                let after: std::collections::BTreeSet<_> = found
                    .devices
                    .iter()
                    .map(|d| d.descriptor.id.clone())
                    .collect();
                assert_eq!(
                    ids, after,
                    "Virtual output must never become an input device"
                );
            }
            target.stop().unwrap();
        }
        #[test]
        fn system_runtime_discovery_is_optional_and_never_activates_output() {
            let found = super::discover();
            println!("{} ({} devices)", found.detail, found.devices.len());
            assert!(!found.detail.is_empty());
            for device in found.devices {
                assert!(device.descriptor.id.starts_with("xinput-"));
                assert!(!device.descriptor.lightbar_supported);
            }
        }
    }
}
#[cfg(windows)]
pub use windows::{Device, discover};
#[cfg(not(windows))]
pub struct Device {
    pub descriptor: DeviceDescriptor,
    pub hid_path: String,
}
#[cfg(not(windows))]
impl Device {
    pub fn read(&mut self) -> Result<Option<(InputState, bool)>, String> {
        Err("Xbox input is available on Windows only.".into())
    }
    pub fn write(&mut self, _report: FeedbackReport) -> Result<(), String> {
        Err("Xbox feedback is available on Windows only.".into())
    }
}
#[cfg(not(windows))]
pub fn discover() -> Discovery {
    Discovery {
        devices: vec![],
        detail: "Xbox-compatible input is available on Windows only.".into(),
    }
}
