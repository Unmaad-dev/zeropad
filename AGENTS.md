# ZeroPad development

ZeroPad is a Windows-first Tauri 2 app with React, TypeScript, Tailwind 4, and
shadcn/ui using Base UI. This repository does not use Next.js.

- Read current upstream documentation before using framework APIs.
- Keep controller protocols in zeropad-core adapters, never in UI code.
- Keep virtual output backends independent of physical controller models.
- Rust models are the IPC source of truth. Run cargo test to regenerate bindings.
- Never feed virtual output back into physical input discovery.
- Never enable output automatically at startup or after input loss.
- Release held controls and stop output on disconnect or shutdown.
- Unknown devices are unsupported; never guess a protocol from a device name.
- Browser samples are opt-in and must never enable hardware output.
- Never install or configure system drivers silently.
- Preserve invalid and future-version profiles rather than overwriting them.
- Use shadcn primitives backed by Base UI, not Radix.
- Verify npm run build, npm test, npm run test:e2e, cargo fmt --all -- --check,
  cargo clippy --workspace --all-targets -- -D warnings, and cargo test --workspace.
- Record actual hardware verification separately from synthetic report tests.

- After verification, commit and push task changes to origin. Preserve unrelated user changes.
