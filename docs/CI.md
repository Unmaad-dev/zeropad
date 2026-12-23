# Continuous integration

ZeroPad is verified on GitHub Actions with GitHub's hosted `windows-latest` runner.
[ci.yml](../.github/workflows/ci.yml) runs on every push and pull request: Prettier,
`cargo fmt`, strict Clippy, Rust tests, the generated IPC contract check, the
frontend build, unit tests, Edge browser tests and `npm audit`.

The workflow has read-only repository permissions and receives no secrets: no
signing key, GitHub release token or Cloudflare credential. Pull requests from
forks therefore run safely. No physical controller is attached, so these checks
do not establish real controller, rumble or gameplay compatibility; record that
in [verification](verification.md).

Releases are not built by CI. They are prepared, tested and published from a
maintainer's Windows PC as described in [Releasing](RELEASING.md).

The earlier Forgejo setup used an on-demand runner on a personal PC. It was retired
with the Forgejo server on 2026-12-23; links to its runs in older records no longer
resolve.
