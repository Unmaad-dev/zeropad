# Verification record

Synthetic tests, browser previews, native smoke checks, and manual hardware
reports provide different levels of evidence. They are recorded separately here.

## On-demand Windows Actions — 2026-10-13

The repository-scoped runner on the owner's PC completed
[run 9](https://git.checkpointzero.net/coldweather/zeropad/actions/runs/9) successfully
in 3 minutes 9 seconds, for source d4a03efef0. The runner exited after its one job;
no service or scheduled task was installed. Public PR workflows are excluded,
verification loads no release credentials, and source checkout does not persist
its temporary job credential.

The actual remote job passed npm ci, formatting, Rust fmt/clippy/tests, generated
IPC contract consistency, frontend build/tests, release-tool tests, Edge browser
scenarios and the production dependency audit. It used a separate workspace and
Cargo cache. These are synthetic checks; no physical controller or clean-PC
installer test was performed during this CI run. The public release remains
0.2.3 alpha 1, and its installer/update metadata are unchanged.

Older Actions runs had no runner and were cancelled before execution. The release
cross is that historical source-commit result, separate from installer verification.
See [CI operations](CI.md) for manual start and stop instructions.

## Xbox input and user support — 2026-10-13

**0.2.4 is a development build, not a published installer.** The 0.2.3 public
artifacts and update manifest remain unchanged.

- Windows GameInput starts successfully on this PC. No physical Xbox controller
  was connected; real Xbox/XInput input, rumble, gameplay, USB, Bluetooth and
  receiver validation remain pending.
- Canonical decoder tests cover independent simultaneous triggers, axis limits,
  diagonals, neutral input, reserved bits, and invalid/nonfinite values.
- The Windows C/Rust ABI checks pass. A temporary neutral ViGEm target was created
  and removed; repeated GameInput discovery did not treat it as physical input.
- Native startup, IPC, background scan stability, missing-device output rejection,
  optional GameInput status, normal shutdown and update checking passed.
  No physical feedback or game-output test was run.
- Executable imports were inspected after static C++ runtime linking: no external
  MSVCP or VCRUNTIME DLL dependency was added.
- 47 Rust tests passed, including the explicit ViGEm exclusion check;
  11 frontend tests, 5 browser scenarios and 16 release-tool tests passed.
  Frontend build, formatting and Rust clippy checks passed.
- About/help navigation and rumble-only capability controls passed their UI checks.
- Eight public wiki pages were published from docs/wiki. Friendly slugs and all
  chapter links were checked. The publishing helper updates existing pages and
  preserves unrelated content.
- Live Forge wiki/releases passed anonymous, mobile, no-JavaScript and signed-in
  ordinary-account checks. The sidebar hides admin Settings from ordinary users;
  direct settings access remains denied. All original attachments are accessible.
- The original Cloudflare installer returns HTTP 200 with its original
  224,382,721-byte size. Release-note edits changed no artifact IDs or URLs.
  The temporary Forge verification account was removed.

Remaining Xbox checks: live controls, Guide/Share limitations, stationary/background
input with a focused game, remapped output, sustained game rumble, receiver/BT
connections, disconnect/reconnect and battery telemetry on actual hardware.

## Public Cloudflare release — 2026-10-13

**ZeroPad 0.2.3 alpha 1 is published.** The installer was built from clean tagged
source `3c8ca2b004f203ed01f218ec1eebab6041584f31` (`v0.2.3-alpha.1`).

- Dedicated Cloudflare R2 bucket: `zeropad-releases`.
- Public HTTPS installer:
  [Windows x64 download](https://downloads.checkpointzero.net/zeropad/v0.2.3-alpha.1/ZeroPad_0.2.3_x64-setup.exe).
- Installer size: **224,382,721 bytes** (213.99 MiB).
- SHA-256: `a5d5cebb4dfbdbbe540f56f5d0639c55c2a8079cc611f49b06b571d3144cbaae`.
- The complete public download matched the local checksum. All seven release
  artifacts were verified before publication.
- Anonymous Forgejo release and update manifest access passed. The repository
  installer URL returns HTTP 303 to Cloudflare, preserving older updater clients.
- Live Edge checks confirmed that both the landing page and rendered README
  expose the Cloudflare installer without sign-in or browser errors.

Windows installation and update checks passed in an isolated installation folder
on the development PC:

1. Installed the verified older 0.2.2 package.
2. Saved a temporary profile, upgraded with the exact 0.2.3 installer, and checked
   that the saved file bytes/settings were preserved.
3. Reinstalled 0.2.2 for a real native update exercise.
4. Discovered the published 0.2.3 update through its normal in-app update flow.
5. Downloaded and verified the full signed installer in **34.2 seconds** on this
   connection. The earlier successful download took 35.7 seconds.
6. Opened and cancelled installation consent, then confirmed installation.
7. Verified automatic restart into 0.2.3, preserved profile bytes/settings,
   Xbox mode off, and no further update offered.
8. Restored the original profile storage and removed the temporary installation.

Also passed: frontend build, 10 frontend tests, four browser workflows, Rust
formatting/clippy, 41 Rust tests, 16 release-tool tests, three website download
tests, formatting, and the production dependency audit (zero advisories).
The default native 0.2.3 startup, IPC, update check, missing-device rejection,
unverified-install rejection, and quiet background discovery checks passed.

No physical controller was connected during this release run. Earlier hardware
and user gameplay evidence remains separate below. Clean-PC setup without
WebView2/ViGEmBus, dedicated DS4/Edge hardware tests, and active-game update
shutdown coverage still require independent testing. Windows Authenticode signing
and a maintained output backend remain stable-release priorities.

The initial pre-upload existence check caused a cached 404 at the installer URL;
that single URL was purged. Existence checks now use unique probe URLs. Hosted
verification retries bounded, ETag-checked ranges after interrupted transfers
and checks the complete SHA-256. Published artifacts were never replaced.

## Updater and release review — 2026-10-12

App version: **0.2.2 alpha**. Added the Forgejo release adapter, explicit native
check/download/install commands, version-bound update signatures, and draft
release tooling. The actual hosting platform is Forgejo.

Passed locally on Windows:

- TypeScript / Vite production build.
- 10 frontend tests across 4 files.
- 4 Edge browser workflows, including disabled update actions in previews.
- 9 release-tool tests with mocked API responses.
- Rust formatting, clippy with warnings denied, and 41 Rust tests.
- A real signed fixture verifies with the embedded update key; changes to either
  payload bytes or the signed version fail verification.
- Production npm dependency audit: 0 advisories.
- Documentation formatting, local links, and workflow YAML parsing.
- Native 0.2.2 startup, IPC, anonymous release check, and rejection of installation
  without a verified download. Live DualSense USB input reported charging.
- The actual 213.99 MiB offline installer signature and signed version verified
  against the app’s embedded key. Tagged source: 7b6333805058d5ea9528bef013633f7baa4d05cd.

The native package's debug symbols were disabled for the Rust checks because
local build space was limited; all workspace targets and tests were still checked.
The public Forgejo repository/API responds without authentication. The new
HTTPS hostname has a valid certificate, and HTTP redirects to HTTPS.

The preliminary 0.2.1 installer exited on its first native release check because
its HTTP client lacked TLS-provider initialization. That installer was not
distributed. A regression test now constructs the client before any network
request and the 0.2.2 candidate includes the fix.

The signed 0.2.2 installer and six companion files were uploaded as a Forgejo
draft. A full 224,380,664-byte download matched SHA-256
`4744bb1945c2a9ec3eed83fe8350fcbae8b3271fefaedd2016461d2a894f09e2`.
Restaging then verified every existing attachment without replacing files.
Anonymous draft discovery and attachment access returned 404, as expected.
The draft has not been published.

Node's downloader interrupted two large-file verification attempts. Windows
draft verification now uses curl with retries and streamed checksums; the
complete live restaging check passed. Credentials travel through stdin and
are kept out of process arguments and logs.

The screenshots use an isolated browser preview. No new physical feedback/output
test, clean-PC installation, or two-version installed update test is established
by these automated results. Remote Windows workflow execution remains pending.

## Earlier source review — 2026-10-12

Reviewed the latest controller UI and documentation for the new initial source
snapshot. App version: **0.2.0**. Earlier commit identifiers were retired by the
forge and local history reset; historical test results below remain dated evidence.

Passed locally on Windows:

- TypeScript / Vite production build.
- 6 frontend unit tests across 2 files.
- 3 Microsoft Edge browser workflows: sample labeling and disabled hardware
  commands; profile create/edit/activate/reload/delete; minimum desktop width.
- Rust formatting and clippy with warnings denied.
- 34 Rust tests, including 12 binding-generation tests.
- No generated TypeScript contract drift.
- Production npm dependency audit: 0 advisories.

Fresh README and guide screenshots show this source's built browser preview with
sample data: light and dark workspaces, feedback controls, profiles, diagnostics,
and the empty state.
They are not evidence of physical controllers or native Xbox output.

Vite warns about chunks over 500 kB. The browser workflows also report Three.js
SVG/shadow API deprecations and shader precision warnings. These did not fail the
checks. The 3D controller is lazy-loaded. No native
rebuild, fresh-PC installer test, or new physical effects test was performed as
part of this documentation review.

Final documentation formatting, screenshot capture, and local link checks passed. Remote CI validation
and remote pipelines remain pending.

## Earlier corrections — 2026-10-11

Diagnostics displayed and copied a stale 0.1.0 version. Diagnostics and the sidebar
now share the version from package.json.

A final minimum-window browser check exposed Xbox controls below the viewport.
In windows at most 760 px high, the decorative relay illustration and repeated
explanation yield space to the controls. The full browser suite passed afterward;
the strengthened minimum-window check also passed with fonts loaded, scroll reset,
and the entire action button in view.

## Earlier native input and output checks

A connected DualSense supplied live Bluetooth input and battery status to the
desktop app. The installed ViGEmBus backend created a virtual Xbox target,
detected independently through XInputGetState. Stopping output removed that new
XInput slot. Output remained stopped after the check.

The user reported **Dragon Ball Z: Kakarot** receiving the controller after
enabling Xbox mode. This is a useful game report, not a full compatibility suite.

Native smoke checks covered desktop startup, real IPC, base profiles, discovery,
and rejection of output for a missing controller. Slow Windows HID discovery was
observed while a development instance was also open. Tests used a longer discovery
allowance and isolated the rescan from missing-device rejection.

## Earlier controller feedback checks — 0.2.0

The native release executable was checked with a live DualSense on USB:

- RGB settings were accepted by HID writes.
- Timed rumble produced a nonzero motor command and an automatic zero-motor stop.
- A muted rumble test was rejected.
- The check created its own virtual Xbox controller, sent XInputSetState to its
  new slot, observed physical HID forwarding, and accepted a zero-motor request.
- Stopping output removed the virtual target.
- Snapshots reported charging over USB and Bluetooth connections.

An isolated probe linked to the release dependencies also accepted RGB writes,
XInput notification forwarding, and neutral-motor cleanup over Bluetooth.
USB input reports were 64 bytes; Bluetooth input reports were 78 bytes. HIDAPI
returned 48 for USB output writes and 547 for a 78-byte Bluetooth output packet
because Windows pads output reports. The engine accepts padding and rejects
genuinely short writes; a regression test covers both.

**These checks establish accepted HID writes and lifecycle behavior.** They do
not independently confirm physical light color, motor feel, charging-to-full
transitions, or vibration during actual gameplay. The full app feedback smoke
ran over USB; Bluetooth feedback additionally used the isolated probe.

## Earlier offline package

Historical archive:
`releases/ZeroPad_0.2.0_windows-x64_testing_20261011-161122.zip`.

Its archived installer, guide, metadata, and SHA-256 checksums were read back.
The setup contains WebView2's offline payload, the official ViGEmBus 1.22.0 setup,
IBM Plex fonts, licenses, and an explicit driver-wizard offer. The Microsoft /
Nefarius setup payload signatures were checked during preparation. NSIS hook
resource paths were checked; silent installation skips the driver offer and
uninstall preserves shared runtime / driver components.

The archive is approximately 213 MiB. Its BUILD.json records a pre-reset source
reference with `workingTreeModified: true`; it does not represent the new initial
snapshot or latest UI. Rebuild from the clean release commit before publication.
Other historical archives may remain locally; they are not supported download
candidates just because they have the same version.

At the time of that earlier review, no fresh-PC installation or remote release publication was recorded.

## Coverage still required

- Real DS4 and dedicated Edge input / effects over USB and Bluetooth.
- Full control sweeps, held-button disconnects, reconnect, sleep/wake, and sustained play.
- Physical feedback confirmation, charging-to-full, and actual game vibration.
- Forced-exit recovery and duplicate-input / HidHide behavior.
- Multiple-device workload and measured input / feedback latency.
- Clean-PC install / upgrade / uninstall and missing-dependency consent paths.
- Windows Authenticode signing, maintained output backend evaluation, and installed updater validation.

See [release readiness](RELEASE-READINESS.md) for the release decision and
[TESTING.md](TESTING.md) for the manual checklist.

## Development dependency advisory

The earlier full npm audit reported 7 high-severity advisory entries through the
development dependency tree, including the braces / micromatch stack-exhaustion
advisory (GHSA-vfj7-8cjw-p6xm) through the shadcn CLI development dependency tree.
The generator is not imported by the application. A clean production-only audit
does not establish that all development dependencies are advisory-free.
Review `npm audit` separately and track the upstream fix.

## Running native checks

```powershell
npm run package:windows
npm run test:native
```

The default native check launches the built app, uses a temporary local WebView2
debugging port, reads IPC, rejects a missing device, and closes its own instance.
It does not enable Xbox output by default.

Optional physical tests:

```powershell
npm run test:native -- --output
npm run test:native -- --output --feedback
```

Close games and other emulators first. These options create their own virtual
target and/or briefly change physical lighting and vibration. See
[controller features](CONTROLLER-FEATURES.md) for light restoration limits.

## Profile sharing and app navigation — 2026-10-13

**0.2.4 development source only.** No public installer, release tag or update
manifest was changed.

- Rust fmt/clippy and 48 tests passed; the physical ViGEm exclusion test remains
  intentionally ignored for this change. Import/export filesystem tests cover
  round-trip data, malformed and future-version documents, unknown fields,
  invalid settings, size limits and preservation of rejected input files.
- Frontend build and all 13 unit tests passed. Six Edge browser scenarios passed,
  including file download/import, review/cancel/save, persistence, unchanged active
  layout, future-version rejection and logo navigation without opening a website.
- Formatting and generated-contract consistency passed. Documentation screenshots
  use isolated browser sample data. The profile-sharing screenshot was inspected.
- The public Profiles and controls wiki chapter was updated from docs/wiki and
  explicitly distinguishes development support from the published 0.2.3 installer.
- Native open/save dialog code compiles and its file parsing/writing is tested;
  manually operating the Windows dialogs remains a smoke-test item. No new
  physical-controller, game, rumble or packaged-installer test was run.

## Regular 0.2.4 release — 2026-10-14

Tag v0.2.4 identifies clean source c95536058236927835a41f895d5b035b78530e9b.
The exact full offline installer is 224,476,844 bytes. Its SHA-256 is
85877d3fdf2b95f29d3b4e0094668fb6b48f1f45e155ab5f3ce946b152764cf9.
The updater signature and signed version 0.2.4 were verified cryptographically
against the existing trusted public key. No signing key was replaced.

- Frontend build, formatting, Rust fmt/clippy, generated contracts and production
  audit passed. All 48 Rust, 13 frontend, 6 browser and 16 release-tool tests passed;
  one hardware-output test remained intentionally ignored.
- Installed the public 0.2.3 baseline into an isolated folder, then upgraded it
  using the exact 0.2.4 installer. Saved profile bytes were unchanged. Bundled
  driver and license resources were present. The installed executable matched
  the tagged build after accounting for Tauri's NSIS bundle marker.
- Native startup, IPC, stable-channel update checking, output-off defaults and
  missing-device output rejection passed in that installed app. A connected
  DualSense USB controller supplied live input and charging telemetry.
- The test installation was uninstalled and prior registry settings restored.
  No driver was installed silently; shared WebView2 and ViGEmBus were preserved.
- Seven immutable release artifacts were staged on Cloudflare and checked with
  full-payload SHA-256 validation before publication. Version and channel in
  BUILD.json/update.json match the tag and package.

This is the first stable-channel build. Alpha users must install 0.2.4 once
manually, because their existing binary filters out stable releases. The previous
installed alpha-to-alpha update exercise remains historical evidence; no automatic
alpha-to-stable installation is claimed. Fresh-PC, Xbox/DS4/Edge, new gameplay,
rumble, Windows Authenticode and manual file-dialog checks remain open.

Public publication checks also passed: the release is neither draft nor prerelease;
all seven attachments are anonymously readable, the installer URL points directly
at Cloudflare with the expected 224,476,844-byte size, and update.json identifies
0.2.4 with the repository redirect URL required by the updater. The rendered README
button and updated profile-sharing wiki chapter passed live Edge checks.

## Legacy alpha upgrade — 2026-10-14

The installed 0.2.3 alpha could not see stable releases. Published a compatibility
entry, v0.2.4-alpha.1, pointing at the unchanged stable 0.2.4 signed installer and
source commit. Its manifest is byte-identical to the stable manifest. The actual
installed alpha discovered version 0.2.4 and downloaded/verified it through the
native updater. An interrupted CDN download succeeded on retry. No installation
was started during verification. Existing installs still require Check for updates;
automatic startup/About checks are currently Unreleased.

UI build, 13 UI tests, six browser tests, 17 release-tool tests, native workspace
tests (48 passed, one hardware-dependent test ignored), formatting and Clippy passed.

## ZeroPad 0.2.5 release — 2026-10-14

Published the regular stable release after frontend/build, UI, browser, native and
release-tool checks passed. The exact offline installer installed into a separate
QA folder and its installed app passed native startup, IPC, controller discovery
and update checks. A DualSense was read over USB, including charging status.
Controller output, physical rumble and a game session were not retested in this run.
Cloudflare bytes passed full SHA-256 verification; an interrupted transfer resumed
without replacing any object. The stable installer and signed manifest are public.
A byte-identical compatibility manifest allows earlier alpha builds to discover
0.2.5; it is not another software build. Wider clean-PC/hardware coverage is pending.

Additional 0.2.5 checks: complete HTTP/1 and HTTP/2 Cloudflare responses matched
224,466,221 bytes and SHA-256 388a3bd5e11b5796a3145b50508abea3346b47e47f06d7085e2e2472f5865b7c.
Minisign verification passed against the app's retained updater public key.
The actual installed 0.2.3 alpha discovered stable 0.2.5 through the compatibility
entry, but repeated native downloads were interrupted before signature verification.
A separate Node HTTP/2 request also failed with a TLS bad-record-MAC error; another
completed with the correct hash. Native old-client download/install is therefore
not claimed as passing in this run. Use the Windows installer for that upgrade;
no update was automatically installed during QA.
