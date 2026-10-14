import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const repository = "https://git.checkpointzero.net/coldweather/zeropad";
const api = "https://git.checkpointzero.net/api/v1/repos/coldweather/zeropad";
export function validateBridge(stable, manifest, tag) {
  assert.equal(stable.tag_name, "v0.2.4");
  assert.equal(stable.draft, false);
  assert.equal(stable.prerelease, false);
  assert.equal(manifest.version, "0.2.4");
  assert.match(tag.commit.sha, /^[a-f0-9]{40}$/);
  const platform = manifest.platforms?.["windows-x86_64"];
  assert.ok(platform?.signature?.length > 30);
  const url = new URL(platform.url);
  assert.equal(url.origin, "https://git.checkpointzero.net");
  assert.equal(
    url.pathname,
    "/coldweather/zeropad/releases/download/v0.2.4/ZeroPad_0.2.4_x64-setup.exe",
  );
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.equal(url.search, "");
  assert.equal(url.hash, "");
}
export async function publishBridge(token) {
  if (!token)
    throw new Error("Load the repository-restricted ZEROPAD_FORGE_TOKEN.");
  async function call(suffix, options = {}, optional = false) {
    const response = await fetch(api + suffix, {
      ...options,
      redirect: "error",
      headers: { Authorization: "token " + token, ...options.headers },
    });
    if (optional && response.status === 404) return null;
    if (!response.ok)
      throw new Error("Forge request failed (" + response.status + ").");
    return response.json();
  }
  const stable = await call("/releases/tags/v0.2.4");
  const tag = await call("/tags/v0.2.4");
  const asset = stable.assets.find((a) => a.name === "update.json");
  assert.ok(asset);
  const source = new URL(asset.browser_download_url);
  assert.equal(source.origin, "https://git.checkpointzero.net");
  assert.ok(source.pathname.startsWith("/coldweather/zeropad/"));
  const response = await fetch(source, { redirect: "error" });
  assert.ok(response.ok);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length < 1048576);
  validateBridge(stable, JSON.parse(bytes.toString()), tag);
  const releases = await call("/releases?limit=50");
  let bridge = releases.find((r) => r.tag_name === "v0.2.4-alpha.1");
  if (!bridge)
    bridge = await call("/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tag_name: "v0.2.4-alpha.1",
        target_commitish: tag.commit.sha,
        name: "ZeroPad 0.2.4 — upgrade for legacy alpha installs",
        draft: true,
        prerelease: true,
        body:
          "This compatibility entry lets earlier alpha installations discover the regular **ZeroPad 0.2.4 stable release**. It uses the exact same signed installer and update manifest; it is not a different software build.\n\nOpen About → Check for updates → Download update → Install and restart. Finish your game first. Saved profiles are preserved.\n\n[Download the stable Windows installer](" +
          repository +
          "/releases/download/v0.2.4/ZeroPad_0.2.4_x64-setup.exe) · [Stable release notes](" +
          repository +
          "/releases/tag/v0.2.4)",
      }),
    });
  assert.equal(bridge.prerelease, true);
  assert.equal(bridge.target_commitish, tag.commit.sha);

  let attachment = bridge.assets.find((a) => a.name === "update.json");
  if (!attachment) {
    assert.equal(
      bridge.draft,
      true,
      "Never mutate an already published bridge",
    );
    attachment = await call(
      "/releases/" + bridge.id + "/assets?name=update.json",
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: bytes,
      },
    );
  }
  const attached = new URL(attachment.browser_download_url);
  assert.equal(attached.origin, source.origin);
  const verification = await fetch(attached, { redirect: "error" });
  assert.ok(verification.ok);
  assert.deepEqual(
    Buffer.from(await verification.arrayBuffer()),
    bytes,
    "Bridge manifest must be byte-identical to stable",
  );
  if (bridge.draft)
    await call("/releases/" + bridge.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft: false }),
    });
  const publishedTag = await call("/tags/v0.2.4-alpha.1");
  assert.equal(publishedTag.commit.sha, tag.commit.sha);
  const publicRelease = await fetch(api + "/releases/tags/v0.2.4-alpha.1", {
    redirect: "error",
  });
  assert.ok(publicRelease.ok);
  const publicData = await publicRelease.json();
  assert.equal(publicData.draft, false);
  assert.equal(publicData.prerelease, true);
  console.log(
    "Published legacy alpha upgrade path to the unchanged, signed stable 0.2.4 installer.",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await publishBridge(process.env.ZEROPAD_FORGE_TOKEN);
