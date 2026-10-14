<p align="center">
  <img src="docs/images/zeropad-mark.svg" width="72" height="72" alt="ZeroPad" />
</p>

<h1 align="center">ZeroPad</h1>
<p align="center"><strong>Your controller. Your way.</strong><br />
Free, open-source controller tools for Windows, by <a href="https://www.checkpointzero.net">Checkpoint Zero</a>.</p>

<p align="center">
  <a href="https://downloads.checkpointzero.net/zeropad/v0.2.5/ZeroPad_0.2.5_x64-setup.exe"><img src="docs/images/download-windows.svg" width="310" height="64" alt="Download ZeroPad 0.2.5 for Windows x64" /></a><br /><br />
  <a href="https://git.checkpointzero.net/coldweather/zeropad/releases">All releases</a> ·
  <a href="https://git.checkpointzero.net/coldweather/zeropad/wiki">User guide</a>
</p>

**0.2.5 · Windows 10/11 x64 · Free forever · MIT license**

Use your PlayStation controller in games that expect an Xbox controller.
See live inputs, save button layouts, tune sticks, and adjust your lightbar and vibration.
No account required. Your profiles stay on your PC.

![ZeroPad controller workspace](docs/screenshots/readme-workspace.png)

_Interface preview with sample input._

## Get playing

1. [Download ZeroPad](https://downloads.checkpointzero.net/zeropad/v0.2.5/ZeroPad_0.2.5_x64-setup.exe) and run setup. No ZIP extraction, Node.js, or Rust needed.
2. If offered, open the bundled **ViGEmBus** driver wizard. Xbox mode needs this driver; its installation asks for administrator approval. Restart if requested.
3. Close other controller emulators, connect your controller over USB or Windows Bluetooth, and open ZeroPad.
4. Click **Turn on Xbox controller mode**, then launch your game. Keep ZeroPad open while playing.

Setup includes WebView2 and the driver installer for offline installation.
Xbox mode starts off each time and stops if your controller disconnects.
If a game was already open, restart it after enabling Xbox mode.

Windows may show an unknown-publisher warning because the app
is not yet Authenticode signed. In-app updates are signed and verified.
ViGEmBus is a retired third-party driver. Clean-PC setup and broader hardware testing
are still in progress. [Release notes and checksums](https://git.checkpointzero.net/coldweather/zeropad/releases/tag/v0.2.5).

## Controllers & features

| Controller                   | USB / Bluetooth             | Testing                                                                             |
| ---------------------------- | --------------------------- | ----------------------------------------------------------------------------------- |
| DualSense                    | Supported                   | Tested with live input and Xbox output; gameplay reported in Dragon Ball Z: Kakarot |
| DualSense Edge               | Standard controls supported | Dedicated hardware testing pending; extra controls not mapped                       |
| Official DualShock 4 v1 / v2 | Implemented                 | Real DS4 testing pending                                                            |
| Xbox / compatible XInput     | Windows GameInput           | Physical hardware testing pending; virtual and unverified devices excluded          |

- Live buttons, sticks, triggers, battery estimates, and charging status.
- Custom button mappings, deadzones, stick swapping, and inversion.
- RGB lightbar, brightness, adjustable game rumble, and a short vibration test.
- Light, dark, and system themes; interactive controller view.

**Included:** Xbox and compatible XInput input, profiles, and
supported rumble are implemented through Windows GameInput. Physical testing is
pending. Reviewed profile import/export lets you back up and share layouts.
Nintendo and unrecognized generic controllers are planned.
Adaptive triggers, advanced DualSense haptics, and gyro mapping are not available yet.
[Full feature details](docs/CONTROLLER-FEATURES.md) · [Roadmap](docs/roadmap.md) · [Changelog](CHANGELOG.md)

## Updates

**Upgrading from an alpha?** Open **About → Check for updates** to upgrade to the
signed stable 0.2.5 installer. You can also use the download button above. Saved
profiles are preserved. A compatibility release makes stable 0.2.5 visible to older
alpha clients. ZeroPad 0.2.5 checks at startup and in About; download and installation require confirmation.

From 0.2.4 onward, open **About ZeroPad → Updates**, check for a release, and download it.
ZeroPad verifies the update signature before offering installation. If a large download
is interrupted, retry or use the Windows installer above.
You confirm installation separately; controller output stops safely, and saved profiles are kept.

Downloads are hosted on Cloudflare. Source and release notes live on
[CheckpointSource](https://git.checkpointzero.net/coldweather/zeropad).

## Help & contribute

[User wiki](https://git.checkpointzero.net/coldweather/zeropad/wiki) ·
[Report a problem](https://git.checkpointzero.net/coldweather/zeropad/issues) ·
[Testing guide](docs/TESTING.md) ·
[Contributing](CONTRIBUTING.md) ·
[Developer setup](docs/DEVELOPMENT.md) ·
[Releasing](docs/RELEASING.md)

Built with Tauri, Rust, React, and shadcn/ui with Base UI.
Controller adapters and virtual output backends are separate so support can grow.
Licensed under [MIT](LICENSE).
