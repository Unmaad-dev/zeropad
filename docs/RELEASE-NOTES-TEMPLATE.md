# ZeroPad 0.2.0 Alpha 1

> Maintainer template: replace the placeholders and record actual test results
> before publishing. This file is not evidence of a published release.

Free, open-source Windows controller tools by Checkpoint Zero.

## In this build

- Updated controller workspace with a rotatable 3D input visualization.
- PlayStation input adapters and explicitly enabled virtual Xbox 360 output.
- Saved input profiles with deadzones, inversion, stick swapping, and remapping.
- Battery / charging telemetry, RGB lightbar controls, and conventional rumble.
- Offline Windows x64 testing installer with WebView2 and optional explicit
  ViGEmBus setup wizard.

## Download and install

Target: Windows 10/11 x64.

Download the attached ZIP and matching SHA-256 sidecar. Extract it and run setup.
Enable **Xbox controller mode** inside ZeroPad before starting an XInput game.

This alpha's app and setup are **unsigned**. The bundled driver has its own
publisher signature. **ViGEmBus is retired** and is the current Xbox-output
dependency. HidHide is optional and separate.

## Verified on this release artifact

- Source tag / commit: REPLACE.
- BUILD.json version / architecture / clean source: REPLACE.
- ZIP SHA-256: REPLACE.
- Automated check result: REPLACE.
- Clean Windows installation / upgrade / uninstall: REPLACE.
- Physical controller models, USB / Bluetooth, games, and feedback results: REPLACE.

Keep synthetic and browser tests separate from actual hardware results.

## Known limits

- DualSense has prior hardware smoke evidence; confirm this exact build's result.
- DS4 and Edge need dedicated physical testing unless recorded above.
- One virtual Xbox controller at a time.
- Active profile selection and controller feedback settings are session-local.
- No adaptive triggers, advanced haptics, calibrated gyro, or touchpad mouse.
- Xbox mode does not resume automatically after restart or input loss.
- Forced-exit recovery, wider hardware coverage, and a maintained output strategy
  remain release priorities.

## Report a problem

Include app version, Windows build, controller model, connection, game / launcher,
steps, and separate input / output / feedback results. Review diagnostics before
sharing them.
