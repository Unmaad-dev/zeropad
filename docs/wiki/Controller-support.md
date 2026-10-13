# Controller support

**Published download: 0.2.3 alpha.** Implementation and hardware testing are separate: an adapter with passing protocol tests still needs testing with real controllers and games.

| Controller                                    | Connection                          | Status                                                                                                                |
| --------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| DualSense                                     | USB / Bluetooth                     | Implemented; live input and Xbox output verified. Gameplay reported in Dragon Ball Z: Kakarot.                        |
| DualSense Edge                                | USB / Bluetooth                     | Standard controls implemented; dedicated hardware testing pending. Extra paddles and function buttons are not mapped. |
| Official DualShock 4 v1 / v2                  | USB / Bluetooth                     | Implemented; dedicated hardware testing pending. Third-party clones are not assumed compatible.                       |
| Xbox and XInput-compatible                    | USB / Bluetooth / wireless receiver | **Next development build only.** Implemented with Windows GameInput; physical testing pending.                        |
| Nintendo and unrecognized generic controllers | —                                   | Planned.                                                                                                              |

## Xbox input in the next build

Windows GameInput must recognize the device as an Xbox 360 or Xbox One-family gamepad. A compatible third-party controller should use its **XInput mode**. DInput modes, arbitrary HID gamepads, wheels, and controllers identified only by a friendly name are not accepted as Xbox input.

ZeroPad verifies the controller's physical USB/Bluetooth ancestry and excludes software devices, including its own virtual Xbox output. If the optional Windows GameInput runtime cannot start, PlayStation HID input remains available and Diagnostics explains the failure.

Buttons, sticks, independent triggers, profiles, available battery information, and supported main-motor rumble are implemented. Guide/Share, Elite extra controls, trigger motors, and configurable Xbox lighting are not implemented. Battery information may be unavailable; a USB cable does not prove the controller is charging.

## PlayStation features

Live controls, mappings, stick tuning, battery estimates, charging status, RGB lightbar, and conventional rumble are implemented. Basic Bluetooth reports may omit battery data. Advanced DualSense haptics, adaptive triggers, gyro aiming, and touchpad mouse are planned.

Help us verify your model: [Get help and contribute](Get-help). See [recorded test evidence](https://git.checkpointzero.net/coldweather/zeropad/src/branch/codex/foundation/docs/verification.md) for the details.
