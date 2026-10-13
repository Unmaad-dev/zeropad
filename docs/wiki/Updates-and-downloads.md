# Updates and downloads

[**Download the current Windows x64 installer ↓**](https://downloads.checkpointzero.net/zeropad/v0.2.3-alpha.1/ZeroPad_0.2.3_x64-setup.exe) · [All releases](https://git.checkpointzero.net/coldweather/zeropad/releases)

The latest published installer is **0.2.3 alpha**. It includes PlayStation support; Xbox input is currently in the next development build.

## Update inside the app

1. Open **About ZeroPad → Updates**.
2. Click **Check for updates**.
3. Read the release notes and download the offered update.
4. Confirm installation when ready. Controller output and vibration stop before setup; the app restarts afterward.

Downloads and installation are separate actions. ZeroPad verifies the update signature before allowing installation. Saved profiles are kept. Close your game before updating and turn Xbox mode on again afterward.

## Update manually

Get the Windows **setup.exe** from the releases page and run it over your existing installation. Source ZIPs, signatures, update manifests, and build metadata are for developers and verification; you do not need them to install ZeroPad.

Downloads are served through Cloudflare. Release notes and source remain on Checkpoint Zero Forge. Reading and downloading need no account.

## Alpha status

The installer is not yet Windows Authenticode signed. SmartScreen may show an unknown-publisher warning. The signed updater uses a separate verification system and cannot make Windows recognize the installer publisher.

ViGEmBus is retired; replacing it with a maintained output backend and completing broader hardware and clean-PC testing are required before stable release.

If an update fails, keep the existing app and retry. Never bypass a signature-verification failure. [Report an update problem](Get-help).
