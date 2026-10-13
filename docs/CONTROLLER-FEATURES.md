# Controller features

The published installer is 0.2.3 alpha. Xbox input below is in the upcoming
0.2.4 development build; dedicated physical Xbox/DS4/Edge testing is pending.
See the [user wiki](https://git.checkpointzero.net/coldweather/zeropad/wiki) for setup and troubleshooting.

## Supported paths

| Feature                                          | DualSense / Edge        | Official DualShock 4 v1 / v2      |
| ------------------------------------------------ | ----------------------- | --------------------------------- |
| Buttons, sticks and triggers; Xbox compatibility | USB + Bluetooth         | USB + Bluetooth                   |
| Battery estimate and charging/full status        | Full USB/BT reports     | Full USB/BT reports               |
| RGB lightbar, brightness, lights off             | USB + Bluetooth encoder | USB + Bluetooth encoder           |
| Conventional game rumble via virtual Xbox        | USB + Bluetooth encoder | USB + Bluetooth encoder           |
| Rumble enable/strength and 600 ms test           | Implemented             | Implemented                       |
| Adaptive triggers / advanced audio haptics       | Future work             | Hardware has no adaptive triggers |
| Gyro aiming / touchpad mouse                     | Future work             | Future work                       |

DS4 adapters recognize Sony IDs 054c:05c4 and 054c:09cc. Unknown models and
third-party clones do not receive guessed reports. Edge uses standard DualSense
controls; extra paddles/function buttons are not mapped yet. See [verification.md](verification.md)
for actual hardware coverage: protocol/unit tests alone do not prove a controller
model works physically.

Battery percentages are estimates from 10% report ranges. A charging controller
can remain connected over Bluetooth while a USB charger supplies power. We read
the reported charging state, not the connection type. Missing/basic reports and
invalid readings show an unavailable percentage; a charging error does not become
a false 0% battery.

## Xbox and XInput-compatible input (next development build)

Windows GameInput opens only Xbox-family gamepads with verified physical USB or
Bluetooth ancestry, including supported wireless receivers. Virtual devices and
unverified origins are rejected. Input decoding lives in zeropad-core; output and
feedback arbitration remain independent of the controller model.

Implemented: buttons, sticks, separate triggers, profiles, battery information
when Windows supplies it, and supported main-motor rumble. No RGB lighting,
Guide/Share or Elite extra controls, trigger-motor effects, arbitrary DInput or
generic HID decoding. Compatible third-party devices must use their XInput mode.
Windows GameInput is optional: an unavailable runtime is shown in Diagnostics;
the PlayStation HID provider continues operating.

## Use

![Current lightbar and rumble controls](screenshots/readme-feedback.png)

_Browser sample capture from 2026-10-12. It demonstrates the UI, not physical feedback._

Choose a connected controller, then open Lights & vibration. Select a preset or
custom color, adjust brightness or rumble strength, and apply controller settings.
Lights off sends black. The existing light is unchanged until you choose a color.

Test rumble runs for 600 ms without requiring Xbox mode. Apply edited settings
before testing. Game rumble is forwarded while Xbox mode is on; the game must
send XInput vibration and have vibration enabled. Stop rumble cancels the test
and current vibration; later game requests can vibrate again. Disable rumble and
apply to keep it muted.

Settings belong to the current physical connection and reset after reconnect or
restart. They are separate from input mapping profiles. Motor stop packets leave
the lightbar untouched; normal shutdown stops any motors ZeroPad activated.
Force termination cannot run cleanup. A failed HID write surfaces an error,
attempts a neutral motor packet, and requires explicit settings reapplication.

The DS5 path uses firmware-independent classic rumble emulation, not game-authored
advanced DualSense haptics. Audio, microphone settings, and trigger effects are
not modified by these packets. Bluetooth packets have sequence/header/CRC handling.
Rumble forwarding is independent of physical controller model. HID enumeration
runs in the background so slow Windows scans do not stall normal input/feedback.

## Verification commands

    npm run package:windows
    npm run test:native -- --feedback
    npm run test:native -- --output --feedback

The feedback check briefly sets a blue light and vibrates a connected controller,
then stops motors and restores session settings. Original physical light color
cannot be queried, so a previously unmanaged light may remain blue afterward.
The output check creates its own virtual controller, sends XInputSetState to that
new slot, checks HID delivery and zero-motor stop, and removes the virtual device.
It does not send vibration to existing XInput slots. Close games and other mapping
tools for a controlled hardware test.

## Next useful additions

- Persistent controller preferences and per-game profiles.
- Low-battery alerts and optional battery-driven light colors.
- Touchpad mouse, swipe gestures, and calibrated gyro aiming.
- DualSense trigger resistance/vibration presets with explicit reset handling.
- Edge extra-button mappings and additional controller adapters.
- Multiple virtual output slots, tray and startup controls.

Advanced game-authored DualSense haptics need a separate audio/native integration
path. Xbox rumble alone cannot recover effects a game never sends.

## Back up or share a profile (0.2.4 development)

This feature is not in the public 0.2.3 installer yet.

- Choose **Export** on a saved profile to save one layout as a JSON file.
- Choose **Import profile** and select that file. Review the new draft, rename it
  if needed, then **Save profile**. Cancel leaves your saved layouts untouched.
- Import makes a copy with a new ID. It does not replace Everyday or another
  layout, select the profile, or start Xbox mode. Choose **Use** separately.
- Files include mappings and deadzones; lights, rumble, device identifiers and
  per-game settings are not included. Malformed, oversized (over 64 KiB), unknown
  field and future-version files are rejected without changing the original.
