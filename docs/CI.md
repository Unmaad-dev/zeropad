# Windows Actions on this PC

Verification uses a repository-scoped, on-demand Windows runner. Only pushes by
`coldweather` to `codex/foundation` or `main`, and manual dispatches by that account,
run the verification workflow. Public pull-request workflows are not enabled on
this personal machine. A push queues a check; the runner stays stopped until started.

## Run a check

From the ZeroPad checkout:

```powershell
powershell -NoProfile -File ./scripts/start-local-ci.ps1
```

The runner handles one queued job and exits. If nothing is queued it waits;
press Ctrl+C to stop waiting. Re-run this command for the next check.
Use **Actions → Windows verification → Run workflow** to queue a manual check.
No Windows service, scheduled task or boot startup is installed.

Keep the PC awake and connected while checking. The job has a 60-minute timeout
and runs the [developer checks](DEVELOPMENT.md), including Edge browser tests.
No physical controller is required; ignored hardware tests are excluded. These
checks do not establish real controller, rumble or gameplay compatibility.

## Setup on another Windows PC

Install the prerequisites in [Developer setup](DEVELOPMENT.md), including PowerShell
7 (`pwsh`), Git, Node.js, Rust/MSVC, the required Windows SDK and Microsoft Edge.
Load the existing repository-restricted token through its secure local store;
then run:

```powershell
powershell -NoProfile -File ./scripts/setup-local-ci.ps1
```

Setup verifies the pinned official Gitea Runner 5.0.0 binary against its published
SHA-256 and registers it through Forgejo 15's repository-scoped runner API.
The compatible runner declares only `zeropad-local-windows:host`; it does not accept
release jobs. Registration is kept under `%LOCALAPPDATA%/ZeroPad/ci`, with Windows
permissions restricted to the current user, Administrators and SYSTEM.
The helper refuses a mismatching binary and does not duplicate an existing local
registration. Configure other machines separately; never commit or share `.runner`.

Workspaces and a separate Cargo cache live in `ZeroPadCI` on the checkout's drive
(e.g. `D:/ZeroPadCI`). They are separate from your source checkout and dev artifacts.
One job runs at a time, debug symbols and incremental builds are disabled to reduce
storage use, and admission pauses below 8 GiB free. No shared HTTP cache is exposed.

This is host execution with your Windows account, not a sandbox. Review the source
and dependency changes before starting it. The launcher removes signing, upload,
GitHub and AWS credential variables from the runner process and restores your shell
on exit; personal files on this PC remain accessible to trusted build commands.
The checkout action is pinned and does not persist its temporary job credential.

The runner's offline indicator is expected between checks. Remove this machine's
registration in **Repository settings → Actions → Runners** when retiring it.
Stop an active job before revoking its registration.

## Releases and the historical cross

Public installers are prepared, signed, tested and published using the working
local commands in [Releasing](RELEASING.md). This verification runner never signs
or uploads releases. The previous release workflow is retained as
`docs/ci/release-workflow.example.yml` for a future dedicated release runner; it is
not presented as an executable Actions workflow without that runner and its secrets.

The cross beside `v0.2.3-alpha.1` represents the cancelled source-commit check.
No runner existed when that job was queued, and it never ran. Successful checks on
newer commits do not rewrite that historical result. Published-installer and update
verification is recorded separately in [Verification](verification.md).

[Forgejo runner security](https://forgejo.org/docs/v15.0/admin/actions/security/)
· [Official Windows runner](https://docs.gitea.com/runner/installation/binary/)
