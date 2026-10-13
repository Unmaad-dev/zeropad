# Roadmap

## Foundation (implemented)

- Tauri desktop shell and shadcn/Base UI interface.
- Device-independent input, profiles, and output boundaries.
- PlayStation USB/Bluetooth report decoders and native input monitor.
- Explicit virtual Xbox start/stop with installed ViGEmBus.
- Battery/charging telemetry, RGB lighting, bounded rumble tests and game rumble forwarding.
- Background HID enumeration, separated from input and feedback processing.
- Profile persistence, generated contracts, tests, docs, and original icons.
- Device-aware Windows GameInput Xbox/XInput provider (0.2.4 development only),
  physical-device verification, receiver distinction, and capability-aware feedback.
- About/support hub and a public setup, compatibility, troubleshooting and update wiki.
- Reviewed profile import/export and a central changelog (0.2.4 development only).
- Explicit signed update checks/downloads/installations with channel filtering.
- Forgejo draft release tooling with checksums and tagged-source provenance.

## Compatibility and reliability

- Hardware validation of DS4, DualSense, and Edge over both transports.
- HidHide readiness checks and guided, reversible setup.
- Evaluate maintained output backends before a stable release.
- Measure reconnect and input/feedback latency under device churn.
- Physical Xbox / compatible XInput validation: USB, Bluetooth, receivers,
  simultaneous triggers, background input, game rumble, and disconnect safety.
- Cross-device input providers for Nintendo and generic HID/DirectInput.
- Corrupt-profile recovery and device-aware capabilities.
- Per-controller profiles and multiple output slots.

## Controller experience

- Persistent controller feedback preferences, battery alerts and battery-driven lights.
- Calibrated gyro and touchpad mappings.
- Adaptive trigger configuration with capability checks.
- Native DualSense audio/haptics path, tested game by game.
- Per-game activation.
- Tray, autostart, and low-power idle behavior.

## Public distribution

- Hardware/game compatibility matrix with reproducible results.
- Dependency and license review, signed packages, release notes.
- Validate the signed updater across two installed Windows versions.
- Configure a dedicated Windows release runner and Windows Authenticode signing.
- Downloads and documentation on checkpointzero.net/zeropad.

No release dates or universal compatibility claims until tested.

## Next priorities

1. Validate physical Xbox/XInput and DS4 hardware, including disconnect and rumble.
2. Add guided HidHide readiness checks to help resolve double input.
3. Save feedback preferences per controller, then add optional battery alerts.
4. Add tray controls and explicit startup preferences.

Features ship with updates to the user guide, wiki, changelog and verification record.
