# Developer setup

Windows 10/11 x64, Node.js 22+ (or Bun for package scripts), Rust stable with the
MSVC target, Visual Studio C++ build tools, and WebView2 are required.
See [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm ci
npm run tauri dev
```

The browser-only preview (`npm run dev`) uses opt-in sample data and cannot
control hardware. Real Xbox output needs the ViGEmBus driver.

## Required checks

```powershell
npm run format:check
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
git diff --exit-code -- src/lib/generated
npm run build
npm test
npm run test:e2e
npm run test:release
npm audit --omit=dev
```

Browser checks use Microsoft Edge. Rust tests generate the TypeScript IPC contracts.
Keep protocols in core adapters and output backends independent.
Record physical tests separately from synthetic tests.

## Packages and screenshots

Use [Releasing](RELEASING.md) for signed public installers.
`npm run package:windows` builds the offline testing package.
`npm run tauri build` produces a smaller local build without the full offline bundle.
After a frontend build, `npm run docs:screenshots` refreshes README sample images.

Development app artifacts omit debug symbols and incremental app builds to save
disk space. Dependencies retain their default dev settings.

[Architecture](architecture.md) · [Contributing](../CONTRIBUTING.md)
