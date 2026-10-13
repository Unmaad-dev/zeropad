# Using ZeroPad

For quick setup and troubleshooting, visit the [user wiki](https://git.checkpointzero.net/coldweather/zeropad/wiki).
This file describes the published 0.2.3 installer. The next 0.2.4 development build
adds Xbox/XInput input and a new About/support hub; physical Xbox testing is pending.

ZeroPad 0.2.3 is a Windows x64 alpha. [Download the Windows installer](https://downloads.checkpointzero.net/zeropad/v0.2.3-alpha.1/ZeroPad_0.2.3_x64-setup.exe) and run setup; it includes WebView2 and an optional, explicitly approved ViGEmBus driver wizard. Start with a supported DualSense or official
DualShock 4. Edge support covers standard controls; dedicated Edge testing is pending.

## Connect and play

Close other controller emulators. Connect by USB or pair the controller in Windows
Bluetooth, then select it in ZeroPad's sidebar. Press a button to wake it and
confirm that the live input changes.

Click **Turn on Xbox controller mode** before launching a game that expects
XInput. This creates one virtual Xbox 360 controller. Keep ZeroPad open during
play. The app monitors physical input even with Xbox mode off.

Use **Turn off Xbox controller mode** or the title bar's Stop control to end
output. Output starts off after every app launch and remains off after input loss
or reconnection. Re-enable it when you are ready. Only one controller can supply
virtual output at a time.

## Input and profiles

The controller view shows physical input. The game view shows input after the
active profile; it does not prove that a game has received that input.

The stick monitor compares the physical position with the transformed position.
Report rates count observed packets, not end-to-end game latency.

Open **Profiles** to create, edit, activate, or delete a layout. Profiles support:

- Radial stick deadzones with rescaling outside the deadzone.
- Axis inversion and swapping left / right sticks.
- Simultaneous button remapping, so one mapping does not chain into another.

Saved profiles survive restarts. The active selection is session-local and resets
to the base profile. Input layouts do not currently store lights or rumble settings.

Native layouts live in `profiles.json` under Tauri's app configuration directory
for `net.checkpointzero.zeropad`. Back up the file before repairing it. Invalid or
future-version files are preserved; a corrupt file can currently prevent startup.
A guided recovery screen is planned.

## Controller view and appearance

Drag to rotate the 3D controller. Move the **Render / Drawing** handle to compare
the shaded model and technical drawing while input callouts respond. A flat
drawing is available when WebGL cannot initialize.

Use the theme button at the top right to cycle through light, dark, and system
appearance. The selection is remembered. The sidebar sound button remembers
whether interface sounds are muted.

![ZeroPad controller view in dark appearance](screenshots/readme-workspace-dark.png)

_The current browser sample; hardware output requires the desktop app._

## Charging and battery

The battery chip shows an estimate and the charging state reported by the
controller: charging, full, discharging, not charging, or unknown. Estimates use
coarse 10% report ranges and may change in steps.

A controller can report charging while using Bluetooth if a USB charger supplies
power. Connection type alone does not establish charging. Missing/basic reports
or invalid battery data can show an unavailable percentage.

## Lights and vibration

![Lightbar and rumble settings](screenshots/readme-feedback.png)

_Sample controls shown here. Apply and test on a connected controller in the desktop app._

Open **Lights & vibration**, choose a preset or custom RGB color, set brightness,
and click **Apply controller settings**. The on-screen controller previews your
draft; physical changes require applying it. Lights off sends black.

**Test rumble** runs for 600 ms and stops automatically, even when Xbox mode is
off. Apply edited settings before testing. Game rumble requires Xbox mode and a
game sending XInput vibration; enable vibration in the game too.

**Stop rumble** cancels the current test and vibration. Later game requests can
vibrate again. To stay muted, disable rumble and apply the setting. Strength
scales both conventional motor values.

Feedback settings reset after reconnecting or restarting. Normal shutdown attempts
to stop motors ZeroPad activated. Forced termination cannot execute cleanup.
After a feedback write error, check the connection and explicitly reapply settings.

These controls provide conventional rumble. Adaptive triggers and advanced
DualSense audio haptics are not implemented.

## Updating ZeroPad

Open **About ZeroPad → Updates**, then click **Check for updates**. Read the
notes, download the update, and wait for signature verification. Downloading
does not interrupt your game. Finish playing before choosing **Install and
restart** and confirming: Xbox output and vibration stop while setup runs.
Saved profiles stay in place; Xbox mode starts off after restart.

If a download or signature check fails, installation stays unavailable. Check
your connection and try again. **View releases** opens the official downloads.
The first updater-enabled build must be installed manually; older 0.2.0 builds
have no updater. Alpha builds receive published alpha releases only.

![About ZeroPad and update controls](screenshots/readme-updates.png)

_This browser preview disables native update actions._

## Common problems

| Symptom                                                 | What to check                                                                                         |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Inputs move in ZeroPad, but the game sees no controller | Turn on Xbox controller mode; restart an already-running game                                         |
| Xbox mode reports a missing driver                      | Open Diagnostics; install the bundled ViGEmBus through its explicit wizard, then restart if requested |
| Buttons fire twice or menus skip entries                | Close other emulators; isolate Steam Input; consider the separate HidHide setup                       |
| Controller is visible but says “Adapter needed”         | Its input protocol is not implemented; discovery is not full support                                  |
| Vibration test works, game rumble does not              | Xbox mode must be on and the game must send XInput vibration                                          |
| Lightbar preview changes, physical light does not       | Apply settings; check feedback errors and whether another app owns the controller                     |
| Controller reconnects but Xbox mode stays off           | Re-enable it explicitly; this is intentional                                                          |
| Discovery seems slow                                    | Run one ZeroPad instance and close other controller utilities                                         |

For a Steam title, try disabling that game's Steam Input override while ZeroPad
supplies Xbox output to isolate the translation layers.

HidHide can hide the physical controller from games while allowing ZeroPad to read
it, preventing duplicate input. It is not bundled or configured by ZeroPad. Follow
the [official setup guide](https://docs.nefarius.at/projects/HidHide/Simple-Setup-Guide/)
and allow ZeroPad before hiding a device. It is not required for every game.

## Diagnostics and feedback

Diagnostics show input readiness, output readiness, and engine errors. Review
copied diagnostics before posting: serial numbers and raw identifiers are omitted
by ZeroPad's formatter, but upstream errors may contain device paths.

Include app version, Windows version, controller model, USB / Bluetooth,
game / launcher, reproduction steps, and whether the monitor, Xbox mode, and
feedback worked separately. See [TESTING.md](TESTING.md) for the hardware checklist.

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

The ZeroPad logo returns to Controllers. Visit Checkpoint Zero from **About**.

![Profile import and export controls](screenshots/profile-sharing.png)
