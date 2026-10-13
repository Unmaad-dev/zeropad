import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { verifyAsset } from "./download-asset.mjs";

import { storageUrl } from "./release-storage.mjs";
export { storageUrl } from "./release-storage.mjs";
export async function uploadR2({
  storage,
  tag,
  file,
  folder,
  request = fetch,
  onProgress = () => {},
}) {
  const url = storageUrl(storage, tag, file.name);
  // A pre-upload 404 must never poison the public installer URL in CDN caches.
  const probe = new URL(url);
  probe.searchParams.set("zeropad_probe", randomUUID());
  const existing = await request(probe, { method: "HEAD", redirect: "error" });
  if (existing.ok) {
    onProgress("Verifying immutable R2 artifact: " + file.name);
    if (!(await verifyAsset(url, {}, file.sha256, request)))
      throw new Error(
        "R2 artifact differs; refusing to overwrite: " + file.name,
      );
    return url;
  }
  if (existing.status !== 404)
    throw new Error(
      "R2 public domain is unavailable (" + existing.status + ").",
    );
  const prefix = new URL(storage.publicUrl).pathname.replace(/^\/|\/$/g, "");
  const key = [prefix, tag, file.name].filter(Boolean).join("/");
  onProgress("Uploading to Cloudflare R2: " + file.name);
  const wrangler =
    process.env.ZEROPAD_WRANGLER ||
    (process.platform === "win32" ? "wrangler.exe" : "wrangler");
  const args = [
    "r2",
    "object",
    "put",
    storage.bucket + "/" + key,
    "--remote",
    "--file",
    path.join(folder, file.name),
    "--content-type",
    file.name.endsWith(".json")
      ? "application/json"
      : file.name.endsWith(".exe")
        ? "application/octet-stream"
        : "text/plain; charset=utf-8",
    "--cache-control",
    "public, max-age=31536000, immutable",
    ...(file.name.endsWith(".exe")
      ? ["--content-disposition", 'attachment; filename="' + file.name + '"']
      : []),
  ];
  const result = spawnSync(
    wrangler.endsWith(".js") ? process.execPath : wrangler,
    wrangler.endsWith(".js") ? [wrangler, ...args] : args,
    { stdio: "inherit", windowsHide: true },
  );
  if (result.error || result.status !== 0)
    throw new Error("Cloudflare upload failed: " + file.name);
  onProgress("Verifying public R2 download: " + file.name);
  if (!(await verifyAsset(url, {}, file.sha256, request)))
    throw new Error("Cloudflare download checksum failed: " + file.name);
  return url;
}
