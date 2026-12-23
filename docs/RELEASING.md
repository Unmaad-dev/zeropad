# Releasing ZeroPad

Source, releases and every release file live on GitHub at
[Unmaad-dev/zeropad](https://github.com/Unmaad-dev/zeropad). Versioned Windows
downloads are also mirrored to the dedicated Cloudflare R2 bucket
**zeropad-releases**, served over HTTPS at **downloads.checkpointzero.net/zeropad**.

## One-time setup

Keep the existing updater signing key. Installed apps trust its public key;
changing it breaks updates. The encrypted local key and Windows-protected password
are in `%USERPROFILE%/.zeropad`. Back up the encrypted key and its password securely;
the protected XML alone is not portable.

Local publishing uses the existing Wrangler Cloudflare login (`wrangler whoami`).
The release uploader needs access to this bucket; no storage credentials are
bundled in the app or uploaded with artifacts.
Releases currently use the local commands below. The on-demand Windows runner
only verifies code; it does not receive release keys or upload credentials.
The dedicated release workflow is retained as docs/ci/release-workflow.example.yml.
For a future dedicated Windows release runner, install Wrangler and configure
`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`,
`TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, and a
fine-grained `ZEROPAD_GITHUB_TOKEN` limited to this repository with
**Contents: read and write**. Restrict runner access to maintainers.
The workflow only stages drafts; publication is a separate command.

The bucket and HTTPS custom domain are provisioned. Keep r2.dev disabled.
Public objects must contain only release artifacts. Never upload keys, environment
files, controller data, or personal logs.

## Prepare

Increment the numeric version in package.json, package-lock.json,
src-tauri/tauri.conf.json, src-tauri/Cargo.toml, and Cargo.lock.
Set release.config.json channel to stable for a regular vX.Y.Z tag or alpha for
a preview tag. Even another alpha must have a larger numeric version. Write release notes
in `docs/releases/<tag>.md`, run the [developer checks](DEVELOPMENT.md),
and commit the intended source. Preserve the current signing key.

```powershell
git tag -a v0.2.4 -m "ZeroPad 0.2.4"
git push origin HEAD v0.2.4
. ./scripts/use-local-signing.ps1
npm run release:prepare -- --tag v0.2.4 --notes docs/releases/v0.2.4.md
```

Preparation requires a clean tree and a tag matching HEAD. It builds the full
offline installer and version-bound updater signature, then writes checksums,
BUILD.json, release notes, testing instructions, update.json, and a local upload
plan under `releases/<tag>`. Existing release folders are not replaced.

## Stage and verify

```powershell
. ./scripts/use-local-release.ps1
npm run release:stage -- --folder releases/v0.2.4
```

`use-local-release.ps1` loads `ZEROPAD_GITHUB_TOKEN` from
`%USERPROFILE%/.zeropad/github-release-token.xml` (a DPAPI-protected SecureString
created with `Read-Host -AsSecureString | Export-Clixml`). Use a fine-grained token
for this repository only, with **Contents: read and write**.

Staging uploads immutable versioned artifacts to R2 and verifies them anonymously,
then creates a GitHub draft release and uploads every file, including the
installer. Each draft attachment is downloaded back through GitHub's authenticated
asset redirect and checked against its SHA-256; the token is never sent to the file
host. A mismatching existing object or attachment stops publication; it is never
overwritten. Matching objects and attachments let an interrupted stage resume.

**update.json uses the GitHub release download URL** for the installer, which the
app's updater requires to stay inside this repository. GitHub redirects that request
to its file host.

Test the exact installer, native startup, profiles, and Xbox output.
Run a real older-version update download, verify its signature, then exercise
installation and restart. Record results and limits in [verification](verification.md).
A clean Windows PC, driver acceptance/decline, and more hardware still need
independent testing; local tests do not establish that coverage.

## Publish

After testing the exact package:

```powershell
npm run release:publish -- --folder releases/v0.2.4 --confirm-tested
```

The publisher re-verifies artifacts before making the draft public, then checks
anonymous release and manifest access. Published releases cannot be replaced.
The app only considers published releases matching its stable channel (alpha clients also accept stable releases in current source) and
selects the highest version. It rejects drafts and reused numeric versions.

Update README's download link and version for each release. Website buttons read
GitHub's public releases API and accept only official download hosts.
The versioned link is permanent; avoid a mutable installer under a "latest" key.
If a bad release is discovered, withdraw it and publish a higher corrected version;
do not silently replace its bytes.

## Signing and installation

Tauri verifies the installer payload and signed version before offering installation.
Installation requires separate user confirmation. Xbox output and rumble stop
before setup; profiles are preserved and output remains off after restart.

Updater signatures are separate from Windows Authenticode. The current alpha
is not Authenticode signed and may show SmartScreen warnings. ViGEmBus is retired
and its separate administrator-approved wizard remains explicit.

To verify an older installed build against a published newer release:

```powershell
$env:ZEROPAD_SMOKE_EXECUTABLE = 'C:\path\to\older\zeropad.exe'
$env:ZEROPAD_SMOKE_PREVIOUS = '1'
node scripts/native-smoke.mjs --download
```

This downloads through the real native updater and verifies its signature. It
opens and cancels the install confirmation; actual installation/restart must be
exercised separately. Clear those two environment variables afterwards.

## CDN verification

Existence checks use unique probe query strings so a missing file cannot cache a
404 at the public download URL. Large-object verification downloads bounded ranges,
checks the ETag and byte ranges, retries interrupted transfers, and hashes the
complete installer. It never skips checksum validation to publish a release.

If the public URL was visited before its upload and still returns a cached 404,
purge that one URL in Cloudflare and retry. A publisher without Cache Purge
permission cannot perform that purge through the API. Update public README links
after publication so visitors see an available release.

The 0.2.3 public release and real installed-version update results are recorded in
[verification](verification.md). Code checks run on GitHub Actions ([CI](CI.md));
releases use the local commands above.

Never replace published artifacts or rebuild an existing version.

### Moving from Forgejo (2026-12-23)

Releases up to 0.2.5 were published on the retired Forgejo server at
git.checkpointzero.net. Only the current 0.2.5 release was recreated on GitHub, with
its original, checksum-verified files; earlier versions remain as git tags. Installed 0.2.5 and earlier builds look for updates on Forgejo, so they no
longer find new versions: those players install the next release once from the
website or GitHub. Builds from this source onward check GitHub. The earlier
alpha-to-stable bridge script targeted Forgejo and was removed.

ZeroPad 0.2.5 checks at startup and on About. Earlier clients use Check for updates
or the Windows installer once; downloads and installation require confirmation.
If a large transfer is interrupted, retry or use the Windows installer link. The
0.2.5 verification record distinguishes old-client discovery, completed CDN/signature
checks and the current PC's interrupted native updater transfers.
