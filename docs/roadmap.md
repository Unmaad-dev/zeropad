# Roadmap

## Foundation (implemented)

- Tauri desktop shell and shadcn/Base UI interface.
- Device-independent input, profiles, and output boundaries.
- PlayStation USB/Bluetooth report decoders and native input monitor.
- Explicit virtual Xbox start/stop with installed ViGEmBus.
- Battery/charging telemetry, RGB lighting, bounded rumble tests and game rumble forwarding.
- Background HID enumeration, separated from input and feedback processing.
- Profile persistence, generated contracts, tests, docs, and original icons.
- Explicit signed update checks/downloads/installations with channel filtering.
- Forgejo draft release tooling with checksums and tagged-source provenance.

## Compatibility and reliability

- Hardware validation of DS4, DualSense, and Edge over both transports.
- HidHide readiness checks and guided, reversible setup.
- Evaluate maintained output backends before a stable release.
- Measure reconnect and input/feedback latency under device churn.
- Cross-device input providers for Xbox, Nintendo, and generic HID/DirectInput.
- Corrupt-profile recovery and device-aware capabilities.
- Per-controller profiles and multiple output slots.

## Controller experience

- Persistent controller feedback preferences, battery alerts and battery-driven lights.
- Calibrated gyro and touchpad mappings.
- Adaptive trigger configuration with capability checks.
- Native DualSense audio/haptics path, tested game by game.
- Per-game activation and profile import/export.
- Tray, autostart, and low-power idle behavior.

## Public distribution

- Hardware/game compatibility matrix with reproducible results.
- Dependency and license review, signed packages, release notes.
- Validate the signed updater across two installed Windows versions.
- Configure a dedicated Windows release runner and Windows Authenticode signing.
- Downloads and documentation on checkpointzero.net/zeropad.

No release dates or universal compatibility claims until tested.
