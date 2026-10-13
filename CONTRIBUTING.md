# Contributing to ZeroPad

ZeroPad is a Windows-first controller app. Contributions should make controller
behavior easier to understand, verify, and recover.

## Start here

Read [README.md](README.md), [AGENTS.md](AGENTS.md),
[architecture](docs/architecture.md), and [release readiness](docs/RELEASE-READINESS.md).
For a significant feature or new hardware protocol, open an issue describing the
device, behavior, and proposed boundary before sending a large change.

Install the prerequisites in the README, then:

```powershell
npm ci
npm run tauri dev
```

Use `npm run dev` for an isolated interface preview with sample input.

## Keep the boundaries intact

- Put device protocol parsing / encoding in core adapters, not React components.
- Keep physical controller support independent of virtual output backends.
- Register known hardware identifiers; never infer packet layouts from names.
- Keep output explicitly enabled and stopped after input loss or reconnection.
- Preserve invalid and future-version profile data.
- Use shadcn primitives with Base UI.
- Never install or configure drivers silently.
- Do not confuse UI samples or synthetic packets with physical hardware validation.

See AGENTS.md for the full project rules.

## Verify a change

```powershell
npm run format:check
cargo fmt --all -- --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace
git diff --exit-code -- src/lib/generated
npm run build
npm test
npm run test:e2e
npm audit --omit=dev
```

Rust tests regenerate TypeScript contracts. If intentionally changing a model,
commit the generated contracts and run frontend checks afterward.

For UI documentation, run `npm run docs:screenshots` after the frontend build,
inspect the images, and commit intentional updates. Existing browser workflows
also refresh their own documentation screenshots.

Controller or feedback changes need meaningful protocol/lifecycle tests plus
hardware evidence where available. Report which checks you actually ran.
Native output/feedback tests require explicit setup and can affect connected hardware;
follow [verification](docs/verification.md).

## Sending a change

Explain the problem, resulting behavior, validation, and remaining limits.
Include screenshots for meaningful UI changes and model/connection details for
hardware changes. Keep unrelated changes separate.

New dependencies must have compatible licenses and an entry in
[THIRD_PARTY.md](THIRD_PARTY.md) where appropriate. Original contributions are
distributed under the repository's MIT license.

## Reporting bugs and hardware results

Include app version / commit, Windows build, controller model, connection,
game / launcher, steps, expected behavior, and actual behavior. Separate input,
virtual output, and physical feedback results. Use the [testing checklist](docs/TESTING.md).

Review diagnostics for device paths and personal details before sharing.
Never post serial numbers, tokens, or credentials.

## Document features as they land

Every user-facing feature or controller-support change must update the relevant
user guide, docs/wiki chapter, roadmap, CHANGELOG.md under Unreleased, and
verification record in the same change. Separate implemented support from physical
hardware validation and released features from development builds. On publication,
move the matching changelog entries to the released version and publish the wiki.
