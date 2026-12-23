# Changelog

User-facing changes are recorded here. **Unreleased** means development source;
features listed there are not in the public installer until a release is published.

## Unreleased

- ZeroPad now lives on GitHub at [Unmaad-dev/zeropad](https://github.com/Unmaad-dev/zeropad): source, releases, issues and the user guide. The checkpointzero.net Forgejo server is retired.
- Update checks read GitHub's releases. Installed 0.2.5 and earlier copies still look on the retired server, so install the next release once from the website or GitHub; after that, updates are found automatically again.
- Help, changelog, license and issue links in About open GitHub.
- Code checks run on GitHub Actions' hosted Windows runner instead of an on-demand runner on a personal PC.

## 0.2.5 — 2026-10-14

- Refined the controller stage, 3D preview and light/rumble controls.
- Checks for updates at startup and when opening About, with an update notice. Download and installation still require your confirmation.
- Alpha update checks also accept newer stable releases, so preview installs can graduate to stable.

## 0.2.4 — 2026-10-14

### Added

- Xbox and compatible XInput input through Windows GameInput, with physical-device
  verification and supported rumble. Real Xbox hardware testing is still pending.
- Profile import/export: share one layout as a versioned JSON file. Import opens
  a new draft to review; saving keeps existing layouts and active output unchanged.
- Expanded About/support hub and eight public setup and troubleshooting wiki pages.

### Changed

- First regular release on the stable update channel. Existing alpha users install
  0.2.4 through the legacy alpha upgrade release or the Windows installer; profiles are preserved.

- The ZeroPad title-bar logo returns to Controllers. The Checkpoint Zero website
  link lives in About instead of opening from the software logo.

## 0.2.3 alpha 1

- Public Windows x64 installer and signed update payload hosted on Cloudflare.
- Offline WebView2 and explicitly approved optional ViGEmBus setup.
- Preserved profiles through an installed 0.2.2 → 0.2.3 update.

[Full release notes](docs/releases/v0.2.3-alpha.1.md)

## 0.2.2 alpha 1

- Explicit update checking, download progress, signature verification and separate
  installation consent. Output stops before setup and stays off after restart.
- Fixed TLS initialization in release discovery; added tagged-source release tooling.

[Full release notes](docs/releases/v0.2.2-alpha.1.md)
