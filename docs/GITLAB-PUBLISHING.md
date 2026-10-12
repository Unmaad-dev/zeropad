# Publishing ZeroPad on your GitLab

Target instance: **https://git.gamerlog.net/**.
Planned future hostname: **git.checkpointzero.net**.

ZeroPad is a desktop app. GitLab hosts its **source, issues, build pipelines, and
installer releases**. People install the Windows executable on their PCs.
Checkpoint Zero's website can link to the release downloads.

## 1. Repository and commit identity

The project is [coldweather/zeropad](https://git.gamerlog.net/coldweather/zeropad).
The local checkout uses **origin** for GitLab and **codex/foundation** as its
current branch. Normal pushes go to GitLab. The optional **github** remote is
retained as a separate destination; this history reset does not change GitHub.

For a new checkout:

```powershell
git clone https://git.gamerlog.net/coldweather/zeropad.git
cd zeropad
```

Inspect the configured destination and push reviewed commits:

```powershell
git remote -v
git status
git push
```

This checkout uses a project identity for both author and committer:

```powershell
git config --local user.name "Checkpoint Zero"
git config --local user.email "zeropad@users.noreply.git.gamerlog.net"
```

These settings apply only to this repository. Set them in any new maintainer
checkout before committing. Other contributors can use their own public name
and privacy-preserving email. GitLab account display names are managed separately
in the account profile; Git commit identity does not change that profile.

Use the HTTPS credential helper / GitLab token or the SSH clone URL shown by
your instance. Do not embed credentials in remote URLs. Confirm the intended
project visibility, protected-branch rules, and public access before publishing.
The existing branch name can be changed later as a separate maintenance action.

Commit the README images and SVG: their relative paths survive the hostname
change. Keep installers in release storage, not Git. GitLab runner configuration
and remote pipeline execution have not been verified in this documentation review.

## 2. Choose how to build

### First release: local Windows build

You can publish without a GitLab runner. Follow the README verification commands,
review / commit intended generated image and binding updates, then check that the
source tree is clean.

Use an alpha tag that points to the reviewed release commit:

```powershell
git status --porcelain
git tag -a v0.2.0-alpha.1 -m "ZeroPad 0.2.0 alpha 1"
git push origin v0.2.0-alpha.1
npm run package:windows
```

Stop if `git status --porcelain` prints changes. The app currently identifies as
0.2.0; the alpha suffix labels the release channel. Later releases should update
the npm, Tauri, and native crate versions together.

Build from the tagged source, test that exact installer, and inspect BUILD.json:
the commit must match the tag and `workingTreeModified` must be false. Existing
local 0.2.0 ZIPs predate the current UI and are not candidates for this release.

Use the [release readiness](RELEASE-READINESS.md) and [testing](TESTING.md)
checklists before making the installer public.

### Ongoing builds: Windows GitLab Runner

The repository includes [`.gitlab-ci.yml`](../.gitlab-ci.yml):

- `verify_windows` checks formatting, Rust/static checks, generated contracts,
  frontend build, browser workflows, and production dependency advisories.
- `package_windows` is a **manual job on version tags**, after verification.
  It checks version agreement and builds the offline testing package.
- ZIP and sidecar checksum artifacts expire after 14 days.
- There is no automatic release publication or driver installation in this pipeline.

Register a Windows x64 **shell runner** with the tag `windows`, or edit the tag
to match your runner. Install Git, Node.js 24, Rust/MSVC with rustfmt/clippy,
Microsoft C++ Build Tools and Windows SDK, Microsoft Edge, WebView2, and PowerShell.
The packaging scripts also invoke Windows PowerShell 5.1.

Use a dedicated build machine with adequate disk space; reserve at least 25 GB
for a cold dependency / Rust build. A Linux Docker runner cannot run this Windows
native packaging job as configured. Restrict untrusted contributions from running
on a shell runner holding personal files or signing credentials.

Allow outbound downloads to the package registries and official driver/runtime
sources. Packaging downloads payloads; it does not launch their setup wizards.
Native controller tests remain a separate hardware exercise.

Validate the pipeline in your project's **Build → Pipeline editor → Validate**
before the first run. It was syntax-checked locally, but no server-side CI Lint or
remote run has been performed against your instance.

The offline ZIP is around 213 MiB. GitLab's documented default artifact archive
limit is 100 MB, so configure the project / instance limit to accommodate it
(for example 500 MB), and check reverse-proxy upload limits too.
See [artifact limits](https://docs.gitlab.com/ci/jobs/job_artifacts/#set-the-maximum-artifacts-size)
and [Windows Runner setup](https://docs.gitlab.com/runner/install/windows/).

## 3. Publish an alpha release and persistent assets

CI artifacts are temporary build outputs. For website downloads, attach persistent
files through GitLab Releases and the Generic Package Registry. Avoid linking the
website directly to artifacts that expire.

Install a current [GitLab CLI](https://docs.gitlab.com/cli/), then authenticate
interactively to your own host:

```powershell
glab auth login --hostname git.gamerlog.net
```

Choose an authentication method your instance supports. A release-upload token
needs the appropriate project role and API access. Keep it out of the repository.

Prepare release notes from [the template](RELEASE-NOTES-TEMPLATE.md),
recording the actual tests and limits. Save your reviewed notes as
`releases/RELEASE-NOTES.md` locally; the top-level releases folder is ignored.

Select the **exact tested ZIP**, rather than automatically selecting the newest:

```powershell
$taskProject = "https://git.gamerlog.net/coldweather/zeropad"
$taskTag = "v0.2.0-alpha.1"
$taskZip = Get-Item -LiteralPath (Read-Host "Full path to the tested release ZIP")
$taskChecksum = $taskZip.FullName + ".sha256"

glab release create $taskTag $taskZip.FullName $taskChecksum --repo $taskProject --name "ZeroPad 0.2.0 Alpha 1" --notes-file releases/RELEASE-NOTES.md --use-package-registry --package-name zeropad-windows --no-update
```

Run this only after checking the tag, BUILD.json, checksum, clean-PC result, and
release notes. `--no-update` prevents accidentally replacing an existing release.
If the tag does not exist remotely, the CLI can create one from the default
branch: push and verify the intended annotated tag first.

The ZIP already contains setup, TESTING.md, BUILD.json, and SHA256SUMS.txt.
You can optionally attach the setup executable separately, together with its
matching checksum, if you want a direct installer button.

Open the release page in a signed-out browser and download the ZIP and checksum.
Verify the downloaded hash, installation, relative README images, and source tag.
Confirm the package registry permits intended public downloads. Private package
access must not be presented as a public download button.

GitLab's CLI and registry instructions:
[release creation](https://docs.gitlab.com/cli/release/create/),
[generic packages](https://docs.gitlab.com/user/packages/generic_packages/).

## 4. Link Checkpoint Zero's website

Link a **View source** button to the project and a **Download Windows alpha**
button to the release's persistent asset link. Show version, x64 requirement,
alpha label, unsigned status, and ViGEmBus dependency beside the download.

The website does not need to run ZeroPad. A browser preview cannot provide native
HID / virtual Xbox functionality.

## 5. Move to git.checkpointzero.net later

A DNS alias alone is insufficient: GitLab needs its canonical external URL,
certificates, and proxy routing updated.

1. Back up GitLab and its configuration. Schedule the hostname change.
2. Point the new hostname to the same server / reverse proxy.
3. Configure a valid TLS certificate and routing for the new hostname.
4. Update the canonical URL in the installation's persistent configuration.
5. Reconfigure / restart using the procedure for your installation.
6. Test sign-in, HTTPS and SSH clones, packages, releases, and runner connectivity.

For a Linux package / Omnibus installation, edit `/etc/gitlab/gitlab.rb`:

```ruby
external_url "https://git.checkpointzero.net"
```

Then on that server:

```bash
sudo gitlab-ctl reconfigure
```

For GitLab's Docker image, update whichever persistent source currently owns the
setting: the mounted `gitlab.rb` or Compose's `GITLAB_OMNIBUS_CONFIG`. Environment
settings are evaluated before `gitlab.rb` and are not written into it, so avoid
conflicting values. Recreate the container with the existing data volumes using
your normal deployment procedure. Helm/source installations need their own
configuration procedure.

Update local remotes after the new endpoint works:

```powershell
git remote set-url origin https://git.checkpointzero.net/coldweather/zeropad.git
glab auth login --hostname git.checkpointzero.net
```

Update runner server URLs, webhooks, OAuth callbacks, clone links, website links,
and absolute release asset URLs as applicable. Keep an HTTPS redirect from the
old hostname preserving paths for web visitors. Update Git client remotes
explicitly rather than relying on redirects for authenticated pushes or SSH.

Relative README images keep working. Confirm signed-out downloads again after
the migration. No hostname/server changes were performed in this review.

Official configuration references:
[external URL](https://docs.gitlab.com/omnibus/settings/configuration/#configure-the-external-url-for-gitlab),
[Docker configuration](https://docs.gitlab.com/install/docker/configuration/).
