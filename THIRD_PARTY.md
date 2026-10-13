# Third-party notices and protocol references

ZeroPad's original code is MIT licensed. Dependencies retain their upstream licenses.

- Tauri: MIT / Apache-2.0 — https://github.com/tauri-apps/tauri
- Tauri dialog plugin (native file selection): MIT / Apache-2.0 — https://github.com/tauri-apps/plugins-workspace
- rfd (dialog plugin dependency): MIT — https://github.com/PolyMeilex/rfd
- Tauri updater plugin: MIT / Apache-2.0 — https://github.com/tauri-apps/plugins-workspace
- reqwest: MIT / Apache-2.0 — https://github.com/seanmonstar/reqwest
- minisign-verify: MIT — https://github.com/jedisct1/rust-minisign-verify
- React: MIT — https://github.com/facebook/react
- Base UI: MIT — https://github.com/mui/base-ui
- shadcn/ui: MIT — https://github.com/shadcn-ui/ui
- Tailwind CSS: MIT — https://github.com/tailwindlabs/tailwindcss
- Three.js: MIT — https://github.com/mrdoob/three.js
- Lucide: ISC — https://github.com/lucide-icons/lucide
- IBM Plex fonts: SIL Open Font License — https://github.com/IBM/plex
- hidapi Rust bindings: MIT — https://github.com/ruabmbua/hidapi-rs
- HIDAPI C library: BSD-3-Clause / GPL-3.0 — https://github.com/libusb/hidapi
- vigem-client: MIT — https://github.com/CasualX/vigem-client
- ts-rs: MIT — https://github.com/Aleph-Alpha/ts-rs
- tempfile: MIT / Apache-2.0 — https://github.com/Stebalien/tempfile

The independently implemented PlayStation decoders reference protocol layouts in
SDL's HIDAPI drivers:
https://github.com/libsdl-org/SDL/blob/main/src/joystick/hidapi/SDL_hidapi_ps5.c
https://github.com/libsdl-org/SDL/blob/main/src/joystick/hidapi/SDL_hidapi_ps4.c

SDL is zlib licensed. Its source is not vendored or modified here.
The friend-test installer bundles the official ViGEmBus 1.22.0 setup and BSD-3-Clause license. Driver installation is offered explicitly; existing installations are preserved. HidHide remains optional and is not bundled.
The test installer includes generated locked dependency notices under licenses/DEPENDENCY-LICENSES.txt. Microsoft WebView2 is distributed using the Tauri offline Evergreen installer integration.

The original feedback encoders and charging decoders also reference Sony HID
field layouts in the Linux hid-playstation driver:
https://github.com/torvalds/linux/blob/master/drivers/hid/hid-playstation.c
That driver is GPL-2.0-or-later. Its source is not copied, vendored, or linked;
ZeroPad independently implements the packet formats and CRC algorithm.

The original Xbox bridge compiles against the Windows SDK's legacy GameInput
interface and dynamically loads the system GameInput.dll. No GameInput SDK source
or redistributable is vendored. Canonical GameInput button/axis conversion is
implemented in zeropad-core. Build-time C++ compilation uses the cc Rust crate.

References:

- [Microsoft GameInput](https://learn.microsoft.com/en-us/gaming/gdk/docs/features/common/input/overviews/input-overview)
- [Focus policy and previous versions](https://learn.microsoft.com/en-us/gaming/gdk/docs/reference/input/gameinput/enums/gameinputfocuspolicy)
