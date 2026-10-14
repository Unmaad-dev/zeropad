import fs from "node:fs";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const api = "https://git.checkpointzero.net/api/v1/repos/coldweather/zeropad";
export function validateBridge(stable, manifest, tag) {
  assert.match(stable.tag_name, /^v\d+\.\d+\.\d+$/);
  const version = stable.tag_name.slice(1);
  assert.equal(stable.draft, false);
  assert.equal(stable.prerelease, false);
  assert.equal(manifest.version, version);
  assert.match(tag.commit.sha, /^[a-f0-9]{40}$/);
  const platform = manifest.platforms?.["windows-x86_64"];
  assert.ok(platform?.signature?.length > 30);
  const url = new URL(platform.url);
  assert.equal(url.origin, "https://git.checkpointzero.net");
  assert.equal(
    url.pathname,
    `/coldweather/zeropad/releases/download/v${version}/ZeroPad_${version}_x64-setup.exe`,
  );
  assert.equal(url.username, "");
  assert.equal(url.password, "");
  assert.equal(url.search, "");
  assert.equal(url.hash, "");
}
export async function publishBridge(token, version) {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  if (!token)
    throw Error("Load the repository-restricted ZEROPAD_FORGE_TOKEN.");
  const stableTag = "v" + version,
    bridgeTag = stableTag + "-alpha.1";
  async function call(suffix, options = {}) {
    const response = await fetch(api + suffix, {
      ...options,
      redirect: "error",
      headers: { Authorization: "token " + token, ...options.headers },
    });
    if (!response.ok)
      throw Error("Forge request failed (" + response.status + ").");
    return response.json();
  }
  const stable = await call("/releases/tags/" + stableTag),
    tag = await call("/tags/" + stableTag);
  const asset = stable.assets.find((a) => a.name === "update.json");
  assert.ok(asset);
  const source = new URL(asset.browser_download_url);
  assert.equal(source.origin, "https://git.checkpointzero.net");
  assert.equal(source.username, "");
  assert.equal(source.password, "");
  assert.ok(source.pathname.startsWith("/coldweather/zeropad/"));
  const response = await fetch(source, { redirect: "error" });
  assert.ok(response.ok);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.length < 1048576);
  validateBridge(stable, JSON.parse(bytes.toString()), tag);
  const releases = await call("/releases?limit=50");
  let bridge = releases.find((r) => r.tag_name === bridgeTag);
  if (!bridge)
    bridge = await call("/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tag_name: bridgeTag,
        target_commitish: tag.commit.sha,
        name: "ZeroPad " + version + " — upgrade for legacy alpha installs",
        draft: true,
        prerelease: true,
        body:
          stable.body +
          "\n\nThis compatibility entry lets legacy alpha installations discover the unchanged signed stable installer. It is not a different software build. Saved profiles are preserved.",
      }),
    });
  assert.equal(bridge.prerelease, true);
  assert.equal(bridge.target_commitish, tag.commit.sha);
  let attachment = bridge.assets.find((a) => a.name === "update.json");
  if (!attachment) {
    assert.equal(bridge.draft, true, "Never mutate a published bridge");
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
  assert.equal(attached.username, "");
  assert.equal(attached.password, "");
  const verification = await fetch(attached, { redirect: "error" });
  assert.ok(verification.ok);
  assert.deepEqual(Buffer.from(await verification.arrayBuffer()), bytes);
  if (bridge.draft)
    await call("/releases/" + bridge.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft: false }),
    });
  const publishedTag = await call("/tags/" + bridgeTag);
  assert.equal(publishedTag.commit.sha, tag.commit.sha);
  const publicRelease = await fetch(api + "/releases/tags/" + bridgeTag, {
    redirect: "error",
  });
  assert.ok(publicRelease.ok);
  const data = await publicRelease.json();
  assert.equal(data.draft, false);
  assert.equal(data.prerelease, true);
  console.log(
    "Published legacy alpha upgrade path to unchanged signed stable " +
      version +
      ".",
  );
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await publishBridge(
    process.env.ZEROPAD_FORGE_TOKEN,
    JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ).version,
  );
