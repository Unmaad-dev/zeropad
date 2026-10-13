import { storageUrl } from "./release-storage.mjs";
import { createHash } from "node:crypto";
export const sha256 = (bytes) =>
  createHash("sha256").update(bytes).digest("hex");
export function releaseIdentity(tag, version, channel) {
  if (!/^\d+\.\d+\.\d+$/.test(version))
    throw new Error("Use a numeric application version.");
  const expected =
    channel === "alpha"
      ? new RegExp(
          "^v" + version.replaceAll(".", "\\.") + "-alpha\\.[1-9][0-9]*$",
        )
      : new RegExp("^v" + version.replaceAll(".", "\\.") + "$");
  if (!["alpha", "stable"].includes(channel) || !expected.test(tag))
    throw new Error("Tag, version and release channel must agree.");
  return { tag, version, channel };
}
export function compareNumeric(a, b) {
  const x = a.split(".").map(Number),
    y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
  return 0;
}
export function requireNewVersion(version, releases) {
  for (const release of releases.filter((r) => !r.draft)) {
    const old = /^v(\d+\.\d+\.\d+)(?:-[a-z]+\.[0-9]+)?$/.exec(
      release.tag_name,
    )?.[1];
    if (old && compareNumeric(version, old) <= 0)
      throw new Error(
        "Every published release must increase the application version, including alpha releases.",
      );
  }
}
export function manifestFor({
  repository,
  version,
  tag,
  installer,
  signature,
  notes,
  date,
}) {
  const url = new URL(repository);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error("Release repository must use credential-free HTTPS.");
  if (!/^[A-Za-z0-9_.-]+\.exe$/.test(installer))
    throw new Error("Invalid installer name.");
  const decoded = Buffer.from(signature.trim(), "base64").toString("utf8");
  if (!decoded.includes("\tversion:" + version + "\n"))
    throw new Error(
      "Updater signature must be bound to this application version. Use the current Tauri CLI.",
    );
  return {
    version,
    notes,
    pub_date: date,
    platforms: {
      "windows-x86_64": {
        url:
          repository.replace(/\/$/, "") +
          "/releases/download/" +
          encodeURIComponent(tag) +
          "/" +
          installer,
        signature: signature.trim(),
      },
    },
  };
}
export function validatePlan(plan, read) {
  releaseIdentity(plan.tag, plan.version, plan.channel);
  if (!/^[0-9a-f]{40}$/.test(plan.sourceCommit))
    throw new Error("Invalid source commit.");
  if (!Array.isArray(plan.files) || !plan.files.length)
    throw new Error("Release has no files.");
  if (plan.storage) storageUrl(plan.storage, plan.tag, plan.installer);
  const names = new Set();
  for (const file of plan.files) {
    if (!/^[A-Za-z0-9_.-]+$/.test(file.name) || names.has(file.name))
      throw new Error("Invalid or duplicate release filename.");
    names.add(file.name);
    if (sha256(read(file.name)) !== file.sha256)
      throw new Error("Release checksum mismatch: " + file.name);
  }
  for (const name of [
    plan.installer,
    plan.installer + ".sig",
    "update.json",
    "BUILD.json",
    "SHA256SUMS.txt",
    "RELEASE-NOTES.md",
  ]) {
    if (!names.has(name)) throw new Error("Release is missing " + name);
  }
  const metadata = JSON.parse(read("BUILD.json"));
  if (
    metadata.sourceCommit !== plan.sourceCommit ||
    metadata.workingTreeModified ||
    metadata.version !== plan.version ||
    !metadata.updaterSigned
  )
    throw new Error("Release provenance does not match.");
  const manifest = JSON.parse(read("update.json"));
  if (
    manifest.version !== plan.version ||
    manifest.platforms?.["windows-x86_64"]?.url !==
      plan.repository +
        "/releases/download/" +
        encodeURIComponent(plan.tag) +
        "/" +
        plan.installer ||
    manifest.platforms["windows-x86_64"].signature !==
      read(plan.installer + ".sig")
        .toString()
        .trim()
  )
    throw new Error("Update manifest does not match the installer.");
  return plan;
}
