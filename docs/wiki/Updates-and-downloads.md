# Updates and downloads

[**Download the current Windows x64 installer ↓**](https://downloads.checkpointzero.net/zeropad/v0.2.4/ZeroPad_0.2.4_x64-setup.exe) · [All releases](https://git.checkpointzero.net/coldweather/zeropad/releases)

The latest installer is **0.2.4**, including PlayStation and Xbox-compatible input and profile sharing.

## Update inside the app

1. Open **About ZeroPad → Updates**.
2. Click **Check for updates**.
3. Read the release notes and download the offered update.
4. Confirm installation when ready. Controller output and vibration stop before setup; the app restarts afterward.

Downloads and installation are separate actions. ZeroPad verifies the update signature before allowing installation. Saved profiles are kept. Close your game before updating and turn Xbox mode on again afterward.

## Update manually

Get the Windows **setup.exe** from the releases page and run it over your existing installation. Source ZIPs, signatures, update manifests, and build metadata are for developers and verification; you do not need them to install ZeroPad.

Downloads are served through Cloudflare. Release notes and source remain on CheckpointSource. Reading and downloading need no account.

## Installation and testing limits

The installer is not yet Windows Authenticode signed. SmartScreen may show an unknown-publisher warning. The signed updater uses a separate verification system and cannot make Windows recognize the installer publisher.

ViGEmBus is retired. A maintained output backend and broader hardware and clean-PC testing remain on the roadmap.

If an update fails, keep the existing app and retry. Never bypass a signature-verification failure. [Report an update problem](Get-help).

## Moving from alpha to 0.2.4

Install 0.2.4 once through the download link above. Alpha builds only check the
alpha channel, so they will not offer this regular release automatically. Saved
profiles are preserved. Version 0.2.4 checks published stable releases.
