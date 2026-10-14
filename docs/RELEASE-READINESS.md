# Release readiness

## ZeroPad 0.2.4 — 2026-10-14

ZeroPad 0.2.4 is a regular Windows x64 release on the stable update channel,
published at the maintainer's request. It includes PlayStation and Xbox-compatible
input adapters, profiles and reviewed import/export. A regular release label does
not establish universal controller compatibility.

The signed offline installer is built from tag **v0.2.4**, source
**c95536058236927835a41f895d5b035b78530e9b**, with a clean working tree.
Downloads are hosted on Cloudflare. Existing alpha users install it manually once;
older alpha clients filter out stable releases.

| Check                                                | Result                                                    |
| ---------------------------------------------------- | --------------------------------------------------------- |
| Frontend build, formatting, Rust fmt/clippy          | Passed                                                    |
| Rust tests                                           | 48 passed; one physical-output test intentionally ignored |
| Frontend / browser / release-tool tests              | 13 / 6 / 16 passed                                        |
| Production npm dependency audit                      | No advisories                                             |
| Exact installer signature and signed version         | Verified against the existing updater trust key           |
| Isolated 0.2.3 → 0.2.4 installation                  | Passed; saved profiles preserved                          |
| Installed executable and bundled resources           | Verified; expected NSIS bundle marker accounted for       |
| Installed native startup / IPC / stable update check | Passed; Xbox output starts off                            |
| Physical input during installed smoke                | DualSense USB input and charging telemetry observed       |

## Open verification and maintenance work

- Fresh Windows-machine installation and driver acceptance/decline/restart flows.
- Actual DS4, Edge and Xbox-compatible hardware; reconnect, held-control recovery,
  game rumble and broader game coverage. Edge extra controls remain unsupported.
- Windows Authenticode signing. Updater signing is verified separately; the app
  and installer still show an unknown publisher to Windows.
- A maintained replacement for the retired ViGEmBus 1.22.0 backend.
- Corrupt-profile startup recovery, multiple controllers/output slots, persistent
  feedback settings, and manual Windows file-dialog smoke testing.

The isolated test PC already has WebView2 and ViGEmBus. No new game-output or
physical-rumble exercise was performed for this release. These limits remain
visible in the README and release notes.

[Verification record](verification.md) · [Release notes](releases/v0.2.4.md) ·
[Roadmap](roadmap.md) · [Release procedure](RELEASING.md)
