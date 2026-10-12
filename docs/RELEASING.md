# Releasing ZeroPad and delivering updates

ZeroPad uses Forgejo release attachments and Tauri's official updater.
The app's **About ZeroPad → Updates** panel checks only when requested, shows
release notes, downloads with progress, and verifies the installer signature.
Installing is a separate confirmed action. Xbox output and vibration stop before
setup; the app restarts with Xbox mode off. Saved profiles are preserved.

The first installer containing this updater must be installed manually. Old
ZeroPad 0.2.0 builds cannot discover an updater they do not contain.

## Trust and channel

[release.config.json](../release.config.json) defines the repository, platform,
and channel. Alpha builds accept only published `vX.Y.Z-alpha.N` prereleases.
Stable builds accept only published `vX.Y.Z` releases. Drafts and other channels
are ignored. Release selection uses version ordering, not upload timestamps.

Windows installers use a numeric application version. **Increase that version
for every release**, including alpha rebuilds: 0.2.2 alpha 1 → 0.2.3 alpha 1.
Changing only `alpha.N` cannot update an installed app with the same numeric
version. Update package.json, package-lock.json, src-tauri/tauri.conf.json,
src-tauri/Cargo.toml, and Cargo.lock together.

The public verification key is embedded in tauri.conf.json. Installer signatures
also bind the application version, so a manifest cannot relabel an older signed
installer as a newer version. HTTPS is required; there are no app access tokens.
Only release links inside this repository are accepted.

Update signing and Windows **Authenticode** signing are separate. The current
app and installer still lack Authenticode signing. Update signatures do not
remove SmartScreen prompts. ViGEmBus remains the retired output dependency.

## Signing key

An encrypted updater signing key was generated outside the repository at
`%USERPROFILE%/.zeropad/updater.key`. Its password is protected for this Windows
account in `updater-password.xml`, with restricted folder access. Only the public
key is committed. Load the key into the current PowerShell session:

```powershell
. ./scripts/use-local-signing.ps1
```

Back up the encrypted private key **and its password** in a secure password
manager / offline backup before distributing an updater-enabled installer.
Windows-protected password XML alone is not a portable backup. Do not rotate or
regenerate this key after distribution: installed apps trust the original key.
Never paste signing keys or passwords into source, issues, logs, or release notes.

For another build machine, set `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` from your secret store. For the Forgejo
release workflow, configure those same secrets plus `ZEROPAD_FORGE_TOKEN`
with a repository-restricted release upload token (`write:repository`).
Keep the runner and release tags restricted to maintainers.

A local upload token named **ZeroPad local release uploads 2026-10-12** was
provisioned with only `write:repository` access to `coldweather/zeropad`.
Its value is protected for this Windows account at
`%USERPROFILE%/.zeropad/forge-release-token.xml`. Load it without printing it:

```powershell
. ./scripts/use-local-release.ps1
```

This credential is not bundled in the app. Manage or revoke it in Forgejo's
account token settings. The Windows-protected XML is local to this account.

## Prepare a release

Write reviewed notes in `docs/releases/<tag>.md`, commit the intended source,
and run the README checks plus `npm run test:release`. Use the
[hardware checklist](TESTING.md) and [release assessment](RELEASE-READINESS.md).

After committing and verifying a clean tree:

```powershell
git tag -a v0.2.2-alpha.1 -m "ZeroPad 0.2.2 alpha 1"
git push origin v0.2.2-alpha.1
. ./scripts/use-local-signing.ps1
npm run release:prepare -- --tag v0.2.2-alpha.1 --notes docs/releases/v0.2.2-alpha.1.md
```

Preparation checks version agreement, the tag's source commit, clean source,
signing configuration, and version-bound signatures. It builds the complete
offline Windows x64 installer with WebView2, ViGEmBus's explicit wizard, and
dependency notices.

Files appear under `releases/<tag>/`: setup, its .sig, update.json, BUILD.json,
release notes, testing guide, SHA256SUMS.txt, and a local release-plan.json.
The plan records every upload checksum. Existing folders are not overwritten.

## Stage, test, then publish

Set `ZEROPAD_FORGE_TOKEN` in your shell from a secure secret store. Never put it
in a command-line URL or commit it.

```powershell
npm run release:stage -- --folder releases/v0.2.2-alpha.1
```

This verifies local checksums and provenance against the pushed tag, rejects
reused numeric versions, and creates a **draft** with release attachments.
An interrupted upload can resume if existing draft files match exactly.
Published assets are never replaced.

Download and test this exact installer on Windows: fresh installation,
upgrade with saved profiles, decline/accept driver setup, input and Xbox output.
Before advertising automatic updates, also test a genuinely newer signed build
through the installed updater, including an interrupted download, invalid
signature rejection, active output shutdown, and setup failure.

After recording those results and reviewing the draft:

```powershell
npm run release:publish -- --folder releases/v0.2.2-alpha.1 --confirm-tested
```

This explicit command publishes the completed draft and checks anonymous release
and manifest access. It does not modify the tag or silently overwrite a release.
The in-app updater can then discover it.

Website downloads can link to the versioned release installer and checksum
attachments. Release publication is separate from committing or pushing code.

## What has been verified

Source checks, updater UI consent/error recovery, preview isolation, release
provenance/checksum validation, draft staging/resume guards with mocked API responses,
channel selection, trusted URL validation, and signed fixture integrity are
automated. Live anonymous Forgejo API access and the new HTTPS hostname were
checked on 2026-10-12. The real 0.2.2 installer signature and version were verified,
its full hosted download matched the checksum, and live draft restaging verified
all seven attachments. Native Windows startup and the anonymous update check passed.
The 0.2.2 release remains a draft.

A remote Windows runner and a complete two-version Windows update exercise are
still required before claiming distribution validation.
