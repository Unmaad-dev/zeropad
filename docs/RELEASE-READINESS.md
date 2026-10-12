# Release readiness

Assessment date: **2026-10-12**. Reviewed source: the latest controller UI and
documentation in the new initial source snapshot. App version: **0.2.0 alpha**.

## Recommendation

**Publish the source as an open-source project. Keep binaries on an alpha channel.
Do not market this as a stable release or as universally compatible.**

The current UI and native architecture form a useful product. A stable label
depends on installation, controller coverage, and recovery behavior, not visual
polish alone. A public alpha installer should first pass the clean-PC checks below
and be built from the exact clean commit attached to its release.

| Release step             | Assessment                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------ |
| Public source repository | Ready as the reviewed initial source snapshot                                                          |
| Private friend testing   | Appropriate; rebuild to include the latest UI                                                          |
| Public alpha binaries    | Conditional on clean-PC installation, explicit dependency disclosures, and traceable release artifacts |
| Beta                     | Premature until the hardware / game matrix and recovery scenarios are covered                          |
| Stable / 1.0             | Premature; driver strategy, installation, signing, and reliability remain unresolved                   |

## What is already strong

- Physical adapters, normalized input, profiles, feedback, and virtual output have
  separate boundaries. React rendering is outside the controller-to-game path.
- Xbox mode requires an explicit action and does not resume after reconnect.
  Input loss and normal shutdown stop output.
- Saved layouts are versioned and validated; invalid/future data is preserved.
- USB and extended Bluetooth reports have protocol checks, including CRC rejection.
- Charging, RGB settings, conventional game rumble, and timed motor tests exist.
- Offline packaging includes WebView2, the official driver wizard, dependency
  notices, checksums, and build metadata.
- Current automated checks pass: frontend build, 6 frontend tests, 3 browser
  workflows, Rust formatting / clippy, and 34 Rust tests.
- Production npm audit reports zero advisories in this review.

These checks establish specific behaviors. They do not establish complete
hardware compatibility or measured latency.

## Gaps that determine the release label

### 1. Fresh-machine installation

The package has been built and its archived files checked, but the complete
installer flow has not been verified on a clean Windows PC.

Before a public alpha download, record:

- Installation without an existing WebView2 or ViGEmBus installation.
- Accepting and declining the driver offer, including the requested restart.
- Standard-user app installation and the driver's separate administrator prompt.
- Upgrading from an earlier ZeroPad build and preserving saved layouts.
- Uninstalling ZeroPad while preserving shared WebView2 / ViGEmBus.
- Controller input, Xbox output, and a real game after installation.

### 2. Physical controller and game coverage

| Device / scenario                          | Current evidence                                                    | Remaining                                                             |
| ------------------------------------------ | ------------------------------------------------------------------- | --------------------------------------------------------------------- |
| DualSense USB                              | Live input, native app feedback writes and virtual-output lifecycle | Full control sweep, visible light / felt motors, multiple games       |
| DualSense Bluetooth                        | Live input / virtual output; isolated feedback probe                | Full app feedback/game vibration, reconnect and sustained sessions    |
| DualShock 4 USB / Bluetooth                | Synthetic protocol tests                                            | Actual DS4 hardware                                                   |
| DualSense Edge USB / Bluetooth             | Standard adapter implementation                                     | Actual Edge hardware; extra controls remain unsupported               |
| Dragon Ball Z: Kakarot                     | User reported gameplay working after enabling Xbox mode             | Structured control and vibration checklist                            |
| Disconnect, sleep/wake, forced termination | Some synthetic cancellation tests and normal shutdown behavior      | Physical recovery tests, including held controls and active vibration |

Record hardware model, firmware where known, Windows build, connection, game,
app commit/version, results, and reproduction steps. Distinguish accepted HID
writes from visual or tactile confirmation.

### 3. Output driver and recovery

The current backend is **ViGEmBus 1.22.0**, a retired project. The code isolates
virtual output so a replacement can be evaluated independently of controller
adapters. A stable release needs a maintained output strategy and validated
installation, licensing, cleanup, and compatibility.

An alpha can document the existing dependency clearly, but bundling it is a
maintainer decision. Do not imply ZeroPad is driverless or that the dependency is
actively maintained. HidHide remains separate; hiding devices and duplicate-input
scenarios still need testing.

A corrupt profile file currently prevents startup. A recovery screen that preserves
the original file would reduce support friction. Forced termination cannot run
normal controller/motor cleanup and needs a reproducible recovery procedure.

### 4. Distribution and maintenance

- App and setup are unsigned; there is no configured signed update channel.
- Windows / firmware coverage and performance under device churn remain limited.
- The new Three.js view builds and passes browser workflows, but WebView2 GPU
  behavior, fallback, resource usage, and accessibility need broader review.
- Vite reports large chunks. The 3D view is lazy-loaded; this is an optimization
  item, not an observed release-blocking failure.
- Development dependency advisories need tracking separately from the clean
  production npm audit.
- Neither the existing GitHub workflow nor the new GitLab workflow has a remote
  execution result in this assessment.

Signing is a stable-release priority. If an alpha remains unsigned, its release
notes must state that and identify the official download and checksum source.

## Release provenance

Existing testing ZIPs predate the latest UI and the GitLab/local history reset.
The final earlier 0.2.0 package's BUILD.json records a pre-reset source reference
and a modified working tree. It is historical testing evidence and must be
rebuilt from the new clean source snapshot for publication.

For publication:

1. Commit reviewed source, docs, images, and dependency lockfiles.
2. Build from the clean release commit using `npm run package:windows`.
3. Check BUILD.json against that commit, version, architecture, and channel.
4. Run native and clean-PC checks on that exact executable.
5. Tag the same commit and attach that package, checksums, and release notes.
6. Keep alpha limitations visible on the website and release page.

Do not choose a package solely by the newest filename or by its version string.
Do not publish an old archive as the current UI.

See [verification](verification.md), [testing](TESTING.md), and
[GitLab publishing](GITLAB-PUBLISHING.md).
