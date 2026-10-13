import { uploadR2, storageUrl } from "./lib/r2-release.mjs";
import fs from "node:fs";
import { verifyAsset } from "./lib/download-asset.mjs";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { sha256, validatePlan, requireNewVersion } from "./lib/release.mjs";
export async function publishRelease({
  folder,
  token,
  publish = false,
  confirmed = false,
  request = fetch,
  uploadStorage = uploadR2,
  onProgress = () => {},
}) {
  const plan = JSON.parse(
    fs.readFileSync(path.join(folder, "release-plan.json"), "utf8"),
  );
  const read = (name) => fs.readFileSync(path.join(folder, name));
  validatePlan(plan, read);
  if (publish && !confirmed)
    throw new Error(
      "Publishing requires --confirm-tested for this exact installer.",
    );
  if (!token) throw new Error("Set ZEROPAD_FORGE_TOKEN in your environment.");
  const repo = new URL(plan.repository);
  if (repo.protocol !== "https:" || repo.username || repo.password)
    throw new Error("Use credential-free HTTPS.");
  const api = repo.origin + "/api/v1/repos" + repo.pathname;
  const headers = {
    Authorization: "token " + token,
    Accept: "application/json",
  };
  async function call(suffix, options = {}, allow404 = false) {
    const response = await request(api + suffix, {
      ...options,
      headers: { ...headers, ...options.headers },
      redirect: "error",
    });
    if (allow404 && response.status === 404) return null;
    if (!response.ok)
      throw new Error(
        "Forgejo request failed (" + response.status + "): " + suffix,
      );
    return response.status === 204 ? null : response.json();
  }
  const repository = await call("");
  if (repository.private)
    throw new Error("Public updates require a public repository.");
  const remoteTag = await call("/tags/" + encodeURIComponent(plan.tag));
  if (remoteTag.commit?.sha !== plan.sourceCommit)
    throw new Error("Remote tag does not match the packaged source commit.");
  const previous = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await call("/releases?limit=50&page=" + page);
    previous.push(...batch);
    if (batch.length < 50) break;
    if (page === 20) throw new Error("Too many releases to validate.");
  }
  let release = await call(
    "/releases/tags/" + encodeURIComponent(plan.tag),
    {},
    true,
  );
  if (release && !release.draft)
    throw new Error(
      "This release is already published; refusing to replace it.",
    );
  requireNewVersion(plan.version, previous);
  const body = read("RELEASE-NOTES.md").toString();
  if (!release)
    release = await call("/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tag_name: plan.tag,
        target_commitish: plan.sourceCommit,
        name: "ZeroPad " + plan.version + " " + plan.channel,
        body,
        draft: true,
        prerelease: plan.channel !== "stable",
      }),
    });
  // Verify public Cloudflare bytes before attaching or publishing any download.
  if (plan.storage) {
    for (const file of plan.files)
      await uploadStorage({
        storage: plan.storage,
        tag: plan.tag,
        file,
        folder,
        request,
        onProgress,
      });
  }
  const assets = await call("/releases/" + release.id + "/assets");
  for (const file of plan.files) {
    const external = plan.storage && file.name === plan.installer;
    const cloudUrl = external
      ? storageUrl(plan.storage, plan.tag, file.name)
      : null;
    const existing = assets.find((a) => a.name === file.name);
    if (existing) {
      const assetUrl = new URL(existing.browser_download_url);
      if (
        (external
          ? assetUrl.href !== cloudUrl
          : assetUrl.origin !== repo.origin) ||
        assetUrl.username ||
        assetUrl.password
      )
        throw new Error("Untrusted draft asset URL.");
      onProgress("Verifying draft attachment: " + file.name);
      if (
        !(await verifyAsset(
          assetUrl,
          external ? {} : headers,
          file.sha256,
          request,
        ))
      )
        throw new Error("Draft asset differs: " + file.name);
      continue;
    }
    const externalBody = external ? new FormData() : null;
    if (externalBody) externalBody.set("external_url", cloudUrl);
    const result = await call(
      "/releases/" +
        release.id +
        "/assets?name=" +
        encodeURIComponent(file.name),
      {
        method: "POST",
        ...(external
          ? {}
          : { headers: { "Content-Type": "application/octet-stream" } }),
        body: externalBody || read(file.name),
      },
    );
    if (result.name !== file.name)
      throw new Error("Uploaded asset name does not match.");
    if (external && result.browser_download_url !== cloudUrl)
      throw new Error(
        "External attachment does not point to the verified Cloudflare artifact.",
      );
    if (result.browser_download_url) {
      const uploadedUrl = new URL(result.browser_download_url);
      if (
        (!external && uploadedUrl.origin !== repo.origin) ||
        uploadedUrl.username ||
        uploadedUrl.password
      )
        throw new Error("Untrusted uploaded attachment URL.");
      if (
        !(await verifyAsset(
          uploadedUrl,
          external ? {} : headers,
          file.sha256,
          request,
        ))
      )
        throw new Error("Uploaded attachment checksum failed: " + file.name);
    }
  }
  if (publish) {
    await call("/releases/" + release.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ draft: false }),
    });
    const result = await request(
      api + "/releases/tags/" + encodeURIComponent(plan.tag),
      { redirect: "error" },
    );
    if (!result.ok)
      throw new Error(
        "Release was published but anonymous access failed. Check Forgejo visibility.",
      );
    const publicRelease = await result.json();
    const asset = publicRelease.assets.find((a) => a.name === "update.json");
    if (!asset) throw new Error("Published update manifest is missing.");
    const resultManifest = await request(asset.browser_download_url);
    if (
      !resultManifest.ok ||
      sha256(Buffer.from(await resultManifest.arrayBuffer())) !==
        plan.files.find((f) => f.name === "update.json").sha256
    )
      throw new Error("Published manifest failed anonymous verification.");
  }
  return {
    tag: plan.tag,
    draft: !publish,
    url: plan.repository + "/releases/tag/" + plan.tag,
  };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const { values } = parseArgs({
    options: {
      folder: { type: "string" },
      publish: { type: "boolean" },
      "confirm-tested": { type: "boolean" },
    },
  });
  if (!values.folder)
    throw new Error(
      "Usage: npm run release:stage -- --folder releases/v0.2.3-alpha.1",
    );
  const result = await publishRelease({
    folder: path.resolve(values.folder),
    token: process.env.ZEROPAD_FORGE_TOKEN,
    publish: values.publish,
    confirmed: values["confirm-tested"],
    onProgress: console.log,
  });
  console.log(
    (result.draft ? "Draft uploaded: " : "Release published: ") + result.url,
  );
}
