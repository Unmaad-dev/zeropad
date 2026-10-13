# ZeroPad source hosting

The instance is **Forgejo 15**, verified on 2026-10-12. It is not GitLab.
The earlier GitLab-specific commands and pipeline do not apply to this server.

Source: [coldweather/zeropad](https://git.checkpointzero.net/coldweather/zeropad).
Releases: [ZeroPad releases](https://git.checkpointzero.net/coldweather/zeropad/releases).

## Domain and access

The DNS A record points to the existing forge server. Nginx now accepts
`git.checkpointzero.net` and `git.gamerlog.net`; Certbot issued a certificate
covering both. HTTP on the new host redirects to HTTPS. Forgejo's canonical
`DOMAIN`, `SSH_DOMAIN`, and `ROOT_URL` use the new name.

Public repositories and their downloads are readable without sign-in.
Private repositories retain Forgejo's authorization checks.
The server's former `REQUIRE_SIGNIN_VIEW = true` setting blocked public update
downloads and has been changed to `false` with maintainer approval.

The GamerLog workspace contains `scripts/migrate-forge-domain.ps1`, which
prepared and deployed this migration. Server configuration backups are stored
under `/root/forge-domain-backup-20261012T054318Z/`. The old hostname remains
available for existing clones; no GitHub repository was changed.

## Remotes and identity

```powershell
git clone https://git.checkpointzero.net/coldweather/zeropad.git
cd zeropad
git config --local user.name "Checkpoint Zero"
git config --local user.email "zeropad@users.noreply.git.gamerlog.net"
git remote -v
git push
```

In this checkout, `origin` is the forge and is the default push destination.
The optional `github` remote is separate. Keep the existing project commit email
so the identity remains consistent. These settings do not change other
repositories or the Forgejo account profile.

## Releases and Windows CI

Follow [RELEASING.md](RELEASING.md) to build signed installers, upload drafts,
test the exact package, and publish it. Installers live in the dedicated Cloudflare
R2 bucket at `downloads.checkpointzero.net`; Forgejo lists them as external release
attachments and serves the small update manifest and checksums. Do not use temporary
CI artifacts as the updater's distribution path.

[Windows verification](../.forgejo/workflows/verify.yml) runs formatting,
frontend and Rust checks, browser workflows, release-tool tests, and the
production dependency audit.

[Release preparation](../.forgejo/workflows/release.yml) is a manual workflow
that builds a signed offline installer from a reviewed tag and uploads a draft.
It never publishes automatically. It requires a dedicated Windows x64 Forgejo
release runner registered with the label `windows-release:host`, Node.js 24, PowerShell 7,
Rust/MSVC, C++ Build Tools, Edge, WebView2, and enough disk space for a clean build.

Use a separate verification runner labeled `windows:host`. The signing runner
must not also carry the `windows` label, so pull-request verification cannot
schedule on that host.

Enable Actions in the repository and register a runner following the
[Forgejo runner documentation](https://forgejo.org/docs/v15.0/admin/actions/).
Configure protected signing and upload secrets as described in RELEASING.md.
Protect release tags and restrict dispatch to maintainers. Use a dedicated runner;
untrusted pull requests must not have access to signing secrets or personal files.
The workflows have been syntax-checked locally; an actual remote runner execution
remains to be verified.

Forgejo provides its live API schema at
[swagger.v1.json](https://git.checkpointzero.net/swagger.v1.json).
The publisher uses `/api/v1/repos/coldweather/zeropad/releases` and release
attachments, matching this installed server. GitLab's `/api/v4` and `glab`
commands are not used.
