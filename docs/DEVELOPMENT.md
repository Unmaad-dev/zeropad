# Developer setup

Windows 10/11 x64, Node.js 22+ (or Bun for package scripts), Rust stable with the
MSVC target, Visual Studio C++ build tools with Windows SDK 10.0.26100.0 (or a
compatible SDK supplying the legacy GameInput interface), and WebView2 are required.
The native GameInput bridge builds against the SDK header; no Microsoft header or
runtime is bundled. It loads the optional system GameInput.dll at runtime.
The bridge links its C++ standard library statically, so it does not add an
external MSVCP140/VCRUNTIME redistributable requirement.
See [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm ci
npm run tauri dev
```

The browser-only preview (`npm run dev`) uses opt-in sample data and cannot
control hardware. Real Xbox output needs the ViGEmBus driver.

[On-demand Windows Actions](CI.md) runs the same checks on a repository-scoped runner.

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

To check that the input provider excludes ZeroPad's own virtual controller, with
ViGEmBus installed and no physical-controller connection changes during the check:

```powershell
cargo test -p zeropad excludes_own_virtual_xbox_controller -- --ignored
```

This creates a temporary neutral virtual controller and removes it. It does not
send light or rumble commands to physical devices. A physical Xbox controller is
still required to verify axes, simultaneous triggers, reconnects, background input,
profile output, game rumble, and receiver/Bluetooth compatibility.

Wiki sources live in docs/wiki. Load the repository-restricted token with
scripts/use-local-release.ps1, then run scripts/publish-wiki.ps1 -Apply. Publishing
only updates those pages; unrelated wiki pages are preserved.

## Packages and screenshots

Use [Releasing](RELEASING.md) for signed public installers.
`npm run package:windows` builds the offline testing package.
`npm run tauri build` produces a smaller local build without the full offline bundle.
After a frontend build, `npm run docs:screenshots` refreshes README sample images.

Development app artifacts omit debug symbols and incremental app builds to save
disk space. Dependencies retain their default dev settings.

[Architecture](architecture.md) · [Contributing](../CONTRIBUTING.md)
