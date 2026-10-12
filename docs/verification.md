# Verification record

Synthetic tests, browser previews, native smoke checks, and manual hardware
reports provide different levels of evidence. They are recorded separately here.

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

No fresh-PC installation or remote release publication is recorded.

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
