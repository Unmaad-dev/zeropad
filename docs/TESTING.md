# ZeroPad 0.2.0 — Windows alpha testing

This guide describes the current source. Existing archives contain the guide
from their own build; rebuild before sharing the latest UI or documentation.

## Install

Target: Windows 10/11 on an x64 PC. ARM64 and 32-bit packages are not included.
No Node.js, Rust, development tools, or DSX purchase is needed.

1. Extract the ZIP. Verify its sidecar hash and the extracted SHA256SUMS.txt.
2. Run the ZeroPad setup executable.
3. Setup installs the app and, if missing, the bundled Microsoft WebView2 runtime.
4. If the Xbox-output driver is missing, setup offers the bundled ViGEmBus 1.22.0
   wizard. Choosing Yes launches its administrator prompt.
5. Restart Windows if the driver wizard requests it.

ZeroPad's app and setup are unsigned alpha builds. Confirm the download source
and checksums before deciding to run them. The bundled Nefarius driver has its own
verified publisher signature.

If you skip driver setup, run
`dependencies/ViGEmBus_1.22.0_x64_x86_arm64.exe` in the ZeroPad install folder
when ready. Silent installs do not launch it. Existing driver installations are
preserved. Uninstalling ZeroPad preserves shared WebView2 and ViGEmBus.

ViGEmBus is retired. It is the current testing backend while a maintained output
strategy is evaluated. HidHide is separate and is not bundled.

## First game test

1. Close DSX / DualSenseX, DS4Windows, and other controller emulators.
2. Connect a DualSense or official DS4 by USB or Windows Bluetooth.
3. Open ZeroPad and verify the input monitor.
4. Click **Turn on Xbox controller mode**.
5. Start the game; test buttons, sticks, triggers, menus, and gameplay.
6. Stop Xbox mode and confirm that its virtual controller disappears.

The input monitor alone does not create a game-compatible controller. Keep
ZeroPad running during play. Restart an already-running game if it did not notice
the new virtual controller.

If Steam input behaves oddly, isolate it using the game's Steam Input override.
For duplicate input, use the separate
[official HidHide guide](https://docs.nefarius.at/projects/HidHide/Simple-Setup-Guide/).

## Hardware checklist

Record each item as pass, fail, or not tested, with model and connection details.

- [ ] All face buttons, D-pad directions, shoulder/stick clicks, menu controls.
- [ ] Both sticks across their full range and near center.
- [ ] Both analog triggers at rest, partial pressure, and full pressure.
- [ ] The game receives the selected profile's mappings / deadzones.
- [ ] Saved layouts remain after restart; active selection resets as documented.
- [ ] Disconnect with a button held: virtual output stops; no stuck input.
- [ ] Reconnect: input returns, but Xbox mode requires explicit re-enabling.
- [ ] Sleep/wake and a sustained gameplay session.
- [ ] Quit normally with Xbox mode and rumble active: output/motors stop.
- [ ] Duplicate-input behavior with other translation layers isolated.

Run forced-termination recovery as a separate controlled test, not during an
important gameplay session. Record whether stale targets or motors need recovery.

## Charging, lights, and rumble

- [ ] Set a preset / custom light color, apply, and confirm the physical light.
- [ ] Test brightness and lights off.
- [ ] Run the 600 ms vibration test and confirm it stops.
- [ ] Verify different strengths and both motor responses.
- [ ] Disable rumble and apply: tests/game requests stay muted.
- [ ] Re-enable and test actual game vibration with Xbox mode on.
- [ ] Stop rumble: current vibration stops; later game requests can resume it.
- [ ] Disconnect/reconnect: connection-local feedback settings reset.
- [ ] Check charging and full states using USB and a charger while on Bluetooth.

Percentages are estimates. Accepted HID writes alone do not prove the physical
color or motor feel is correct. Conventional rumble is implemented; adaptive
triggers and advanced DualSense haptics are not.

Repeat USB and Bluetooth checks separately. Dedicated DS4 and Edge hardware
coverage is still needed.

## Clean-PC installation checklist

- [ ] No existing WebView2: bundled offline runtime installs successfully.
- [ ] No existing ViGEmBus: accept wizard, install/restart, verify Xbox output.
- [ ] Decline driver offer: input works and Xbox mode explains the missing driver.
- [ ] Standard-user app install and separate driver administrator prompt.
- [ ] Upgrade from earlier ZeroPad; saved profiles remain.
- [ ] Uninstall; app files removed, shared runtime/driver preserved.

## Report results

Include app version, BUILD.json commit, Windows build, controller model and
firmware if known, connection, game / launcher, reproduction steps, and results
for input, Xbox mode, physical feedback, and recovery separately.

Review diagnostics for device paths before sharing. Do not post serial numbers
or credentials.

Included components: ZeroPad, IBM Plex fonts, WebView2's offline runtime payload,
official ViGEmBus setup, MIT license, and dependency notices.

References:
[driver release](https://github.com/nefarius/ViGEmBus/releases/tag/v1.22.0),
[Tauri Windows packaging](https://v2.tauri.app/distribute/windows-installer/).
