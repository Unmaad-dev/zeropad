# Architecture

ZeroPad keeps controller protocols, input transformations, feedback, and virtual
output independent. Windows is the current shipping target.

## Input path

```text
Physical controller
  → HID discovery / InputAdapter, or device-aware Windows GameInput
  → InputState (canonical button positions and axes)
  → Profile (pure transformation)
  → OutputBackend
  → Virtual Xbox controller
  → Windows game
```

React reads snapshots at roughly 30 Hz for the interface. Native input feeds
virtual output directly; React and the 3D render loop do not forward controller
reports to games. UI report rates are observed packet counts, not measured latency.

## Core: crates/zeropad-core

The core has no Tauri or Windows driver dependency. It owns device families,
descriptors, canonical inputs, profile validation / transformation, the adapter
registry, feedback settings, packet encoders, and the output interface.

Input adapters register known VID/PID pairs and parse each device protocol.
Unknown controllers are not guessed from product names. Current PlayStation
adapters cover standard DualSense / Edge and official DS4 v1 / v2 controls.

Feedback codecs encode Sony USB and Bluetooth packets independently of the UI.
Transport-specific headers, sequencing, CRCs, motor scaling, and RGB fields are
covered by synthetic tests.

## Native runtime: src-tauri

The runtime owns native device handles, input processing, profile storage, output
lifecycle, and effect arbitration.

HID enumeration runs in a separate background worker, ordinarily rescanning every
two seconds. The input / feedback worker merges discovery results and opens
supported devices. Slow scans therefore do not run in the normal report-processing
loop, although device opening and feature-report setup still require native calls.

The runtime drains reports in bounded work, decodes them, applies the active
profile, and sends mapped state to the selected virtual target. Its input timeout
is 500 ms. Virtual devices created by ZeroPad are excluded from physical discovery.

The current output backend is isolated in `output.rs`: ViGEmBus via vigem-client.
A replacement must satisfy the same lifecycle and feedback contracts and be tested
physically; replacing it need not rewrite controller adapters.

## Xbox provider (0.2.4 development)

A small original C++ bridge uses the Windows SDK's legacy GameInput COM interface.
It loads GameInput.dll from system32 and negotiates the interface before use.
Background input is explicitly enabled with the documented v0 flag; initial
enumeration completes on the discovery worker before exact PnP path matching.

SetupAPI enumerates HID, XUSB, and GIP interfaces. Configuration Manager ancestry
must reach a physical USB/Bluetooth origin; software roots, ViGEm, vJoy, unknown
origins and failed ancestry queries are rejected. GameInput must classify a device
as an Xbox 360/One-family gamepad. Slots and friendly names are never identities.
Native device IDs deduplicate interfaces, and XInput HID interfaces are not opened
again by the Sony/unknown HID discovery path.

Each session owns its exact GameInput device and retains the DLL/factory. Successful
current-reading queries refresh connection liveness, even when a stationary
controller's timestamp is unchanged; only changed timestamps increment report
counts. Read failures clear state, stop feedback, and stop selected virtual output.
GameInput decoding and validation are pure zeropad-core functions.

Main-motor rumble follows existing effect arbitration. Per-device motor and lightbar
capabilities are independent. A fresh discovery handle never stops motors it has
not controlled; owned effects stop on session loss/drop. Guide/Share, trigger
motors, and advanced Xbox controls are not implemented.

[Microsoft GameInput focus policy](https://learn.microsoft.com/en-us/gaming/gdk/docs/reference/input/gameinput/enums/gameinputfocuspolicy)
documents background behavior and previous interface versions.

## Feedback path

```text
XInput vibration notification → Effect arbitration → Motor scaling → Device feedback encoder → HID write
UI light / motor settings ──────↗
Bounded manual rumble test ─────↗
```

Game vibration is collected from the virtual Xbox target's notifications.
Connection-local settings combine rumble enable/strength, RGB, and brightness.
A manual test is bounded to 600 ms. Disabling rumble mutes game and test requests;
input loss cancels pending effects.

No automatic light or motor change is requested at startup. User actions or game
feedback activate physical writes. Neutral motor packets leave the lightbar
untouched. Failed writes surface an error, attempt neutral cleanup, and require
explicit reapplication. Forced process termination cannot run cleanup.

Current packets provide conventional rumble and lightbar control. They do not
configure adaptive triggers, controller audio, microphone settings, or advanced
DualSense haptics.

## Profiles and contracts

Profiles live in a versioned document. Saves validate first, write and sync a
temporary sibling file, then atomically replace the stored document. In-memory
changes follow successful persistence. Invalid / future-version files are preserved.
A corrupt profile document currently prevents startup; a recovery screen is planned.

Rust structs generate committed TypeScript contracts through ts-rs during Rust
tests. CI checks for drift in `src/lib/generated/`.

The active layout is global and session-local. Persistent saved layouts do not
currently store feedback preferences or automatically attach to games / devices.

## Interface: src

Pages cover controllers, profiles, diagnostics, and About. shadcn primitives use
Base UI. `bridge.ts` is the hardware command boundary.

The Three.js controller view is lazy-loaded, uses original procedural geometry
derived from SVG outlines, and has a flat drawing fallback when WebGL is unavailable.
Interface sounds are synthesized locally and can be muted. Browser samples are
opt-in; browser profiles are isolated and hardware commands are disabled.

## Output lifecycle

Only one virtual target can be active. Starting requires a recognized physical
device with recent decoded input, a valid profile, and an available driver.

Read failure, input timeout, device loss, and normal shutdown stop output and
release held controls. Reconnection and startup never automatically enable it.
Normal exit joins the worker and unplugs the virtual target.

Force termination cannot guarantee cleanup. Stale targets and active vibration
need physical recovery testing before a stable release.

## Updates and release trust

The native updater discovers published releases through GitHub's anonymous releases API,
filters the compiled release channel, and uses Tauri's updater for signature and
signed-version verification. Release manifests and download URLs must use HTTPS
inside the configured repository. No source-hosting token is embedded in the app.

Checks, downloads, and installation are separate native commands. A serialized
pending-update state retains only verified bytes. Installation asks the input
worker to stop output and effects and reject new output/feedback commands before
launching setup. Failed setup preparation reopens commands without restarting
Xbox output. Normal updater exit joins the worker.

Release preparation requires clean tagged source and consistent versions.
Publication validates checksums and the remote tag, stages persistent draft
attachments, and requires explicit confirmation of installer testing before
publishing. See [RELEASING.md](RELEASING.md).

## Extending compatibility

Add new known devices through protocol adapters and, where needed, separate input
providers. HID discovery alone does not provide generic DirectInput, Nintendo, or
XInput-only compatibility. Unsupported devices must stay explicitly unsupported.

Edge currently exposes standard controls. Multiple output targets, per-device
layouts, calibrated motion/touch input, and maintained output drivers are separate
future work. See the [roadmap](roadmap.md).

## Portable profile files

Profile export uses a single-profile document with format `zeropad.profile` and
schemaVersion 1. Native file access stays in Rust behind user-selected dialogs;
the frontend is not granted general filesystem or dialog plugin permissions.
Exports are atomically written. Reads are bounded to 64 KiB, reject unknown fields
and versions, and use core profile validation. Import returns data without touching
the store or output. React opens a draft with a new ID; the ordinary validated save
path persists it only after review. Browser preview uses the same document shape
and a local file/download flow without hardware IPC.
