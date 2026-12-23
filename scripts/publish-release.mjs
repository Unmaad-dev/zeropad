import { uploadR2 } from "./lib/r2-release.mjs";
import fs from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { validatePlan, requireNewVersion } from "./lib/release.mjs";
const GITHUB_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "uploads.github.com",
  "objects.githubusercontent.com",
  "release-assets.githubusercontent.com",
]);
/** owner/name of a credential-free https://github.com/owner/name repository. */
export function githubRepository(value) {
  const url = new URL(value);
  const match = /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(url.pathname);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !match
  )
    throw new Error(
      "Releases are published to a https://github.com/owner/name repository.",
    );
  return match[1] + "/" + match[2];
}
/**
 * Downloads a release file and compares its SHA-256. GitHub answers asset requests
 * with a redirect to its file host; redirects may only stay on GitHub hosts, and the
 * token is dropped as soon as the host changes.
 */
async function verifyGithubAsset(url, headers, expected, request) {
  let target = new URL(url),
    sent = headers;
  for (let hop = 0; hop < 4; hop++) {
    if (target.protocol !== "https:" || !GITHUB_HOSTS.has(target.hostname))
      throw new Error("Untrusted release download host: " + target.hostname);
    const response = await request(target.href, {
      headers: sent,
      redirect: "manual",
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const next = new URL(response.headers.get("location"), target);
      if (next.hostname !== target.hostname) sent = {};
      target = next;
      continue;
    }
    if (!response.ok) return false;
    const hash = createHash("sha256");
    if (response.body)
      for await (const chunk of response.body) hash.update(chunk);
    return hash.digest("hex") === expected;
  }
  throw new Error("Too many release download redirects.");
}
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
  if (!token) throw new Error("Set ZEROPAD_GITHUB_TOKEN in your environment.");
  const slug = githubRepository(plan.repository);
  const api = "https://api.github.com/repos/" + slug;
  const uploads = "https://uploads.github.com/repos/" + slug;
  const github = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const headers = { ...github, Authorization: "Bearer " + token };
  async function call(url, options = {}, allow404 = false) {
    const response = await request(url, {
      ...options,
      headers: { ...headers, ...options.headers },
      redirect: "error",
    });
    if (allow404 && response.status === 404) return null;
    if (!response.ok)
      throw new Error(
        "GitHub request failed (" +
          response.status +
          "): " +
          url.replace(api, "").replace(uploads, "uploads"),
      );
    return response.status === 204 ? null : response.json();
  }
  const repository = await call(api);
  if (repository.private)
    throw new Error("Public updates require a public repository.");
  const remoteTag = await call(
    api + "/commits/" + encodeURIComponent(plan.tag),
  );
  if (remoteTag.sha !== plan.sourceCommit)
    throw new Error("Remote tag does not match the packaged source commit.");
  // Drafts are only listed, never found by tag, so read every release.
  const previous = [];
  for (let page = 1; page <= 20; page++) {
    const batch = await call(api + "/releases?per_page=50&page=" + page);
    previous.push(...batch);
    if (batch.length < 50) break;
    if (page === 20) throw new Error("Too many releases to validate.");
  }
  let release = previous.find((r) => r.tag_name === plan.tag) ?? null;
  if (release && !release.draft)
    throw new Error(
      "This release is already published; refusing to replace it.",
    );
  requireNewVersion(plan.version, previous);
  const body = read("RELEASE-NOTES.md").toString();
  if (!release)
    release = await call(api + "/releases", {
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
  // The Cloudflare mirror is verified before anything is attached on GitHub.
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
  const assets = await call(
    api + "/releases/" + release.id + "/assets?per_page=100",
  );
  const download = { ...headers, Accept: "application/octet-stream" };
  for (const file of plan.files) {
    const existing = assets.find((a) => a.name === file.name);
    if (existing) {
      onProgress("Verifying draft attachment: " + file.name);
      if (
        !(await verifyGithubAsset(existing.url, download, file.sha256, request))
      )
        throw new Error("Draft asset differs: " + file.name);
      continue;
    }
    onProgress("Uploading: " + file.name);
    const result = await call(
      uploads +
        "/releases/" +
        release.id +
        "/assets?name=" +
        encodeURIComponent(file.name),
      {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: read(file.name),
      },
    );
    if (result.name !== file.name)
      throw new Error("Uploaded asset name does not match.");
    if (!(await verifyGithubAsset(result.url, download, file.sha256, request)))
      throw new Error("Uploaded attachment checksum failed: " + file.name);
  }
  if (publish) {
    await call(api + "/releases/" + release.id, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        draft: false,
        make_latest: plan.channel === "stable" ? "true" : "false",
      }),
    });
    // Installed apps read the release anonymously, exactly as checked here.
    const result = await request(
      api + "/releases/tags/" + encodeURIComponent(plan.tag),
      { headers: github, redirect: "error" },
    );
    if (!result.ok)
      throw new Error(
        "Release was published but anonymous access failed. Check repository visibility.",
      );
    const publicRelease = await result.json();
    const asset = publicRelease.assets.find((a) => a.name === "update.json");
    if (!asset) throw new Error("Published update manifest is missing.");
    if (
      !(await verifyGithubAsset(
        asset.browser_download_url,
        {},
        plan.files.find((f) => f.name === "update.json").sha256,
        request,
      ))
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
    token: process.env.ZEROPAD_GITHUB_TOKEN,
    publish: values.publish,
    confirmed: values["confirm-tested"],
    onProgress: console.log,
  });
  console.log(
    (result.draft ? "Draft uploaded: " : "Release published: ") + result.url,
  );
}
