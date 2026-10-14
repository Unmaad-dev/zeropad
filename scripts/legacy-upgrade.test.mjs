import test from "node:test";
import assert from "node:assert/strict";
import { validateBridge } from "./publish-legacy-upgrade.mjs";
const stable = { tag_name: "v0.2.4", draft: false, prerelease: false };
const manifest = {
  version: "0.2.4",
  platforms: {
    "windows-x86_64": {
      url: "https://git.checkpointzero.net/coldweather/zeropad/releases/download/v0.2.4/ZeroPad_0.2.4_x64-setup.exe",
      signature: "s".repeat(100),
    },
  },
};
const tag = { commit: { sha: "a".repeat(40) } };
test("legacy upgrade reuses only the stable signed installer and matching source tag", () => {
  validateBridge(stable, manifest, tag);
  for (const [release, document, source] of [
    [{ ...stable, draft: true }, manifest, tag],
    [{ ...stable, prerelease: true }, manifest, tag],
    [stable, { ...manifest, version: "0.2.5" }, tag],
    [
      stable,
      {
        ...manifest,
        platforms: {
          "windows-x86_64": {
            url: "https://evil.example/setup.exe",
            signature: "s".repeat(100),
          },
        },
      },
      tag,
    ],
    [stable, manifest, { commit: { sha: "wrong" } }],
  ])
    assert.throws(() => validateBridge(release, document, source));
});
