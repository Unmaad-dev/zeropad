import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { sha256 } from "./release.mjs";

export async function verifyAsset(url, headers, expectedHash, request) {
  // Stream public R2 objects with Node TLS. Windows Schannel can fail during
  // large Cloudflare transfers; authenticated Forgejo downloads still use curl.
  if (
    request === fetch &&
    new URL(url).hostname === "downloads.checkpointzero.net"
  ) {
    return verifyPublicAsset(url, expectedHash, request);
  }
  if (process.platform !== "win32" || request !== fetch) {
    const response = await request(url, { headers, redirect: "error" });
    return (
      response.ok &&
      sha256(Buffer.from(await response.arrayBuffer())) === expectedHash
    );
  }
  // Credentials go through stdin, never process arguments or logs.
  if (Object.values(headers).some((value) => /[\r\n]/.test(value)))
    throw new Error("Invalid download header.");
  const folder = fs.mkdtempSync(path.join(tmpdir(), "zeropad-asset-"));
  const file = path.join(folder, "asset");
  try {
    const config =
      Object.entries(headers)
        .map(
          ([key, value]) =>
            'header = "' +
            (key + ": " + value)
              .replaceAll("\\", "\\\\")
              .replaceAll('"', '\\"') +
            '"',
        )
        .join("\n") + "\n";
    const result = spawnSync(
      "curl.exe",
      [
        "--config",
        "-",
        "--proto",
        "=https",
        "--http1.1",
        "--tls-max",
        "1.2",
        "--fail",
        "--silent",
        "--show-error",
        "--retry",
        "2",
        "--retry-all-errors",
        "--max-time",
        "300",
        "--write-out",
        "%{http_code}",
        "--output",
        file,
        url.toString(),
      ],
      { input: config, encoding: "utf8", windowsHide: true },
    );
    if (result.error || result.status !== 0)
      throw new Error(
        "Could not verify a release attachment (HTTP " +
          result.stdout?.trim() +
          "). Check CDN caching and connectivity before retrying.",
      );
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return hash.digest("hex") === expectedHash;
  } finally {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(folder);
  }
}

export async function verifyPublicAsset(url, expectedHash, request = fetch) {
  const head = await request(url, {
    method: "HEAD",
    headers: { "Accept-Encoding": "identity" },
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!head.ok) return false;
  const total = Number(head.headers.get("content-length"));
  const etag = head.headers.get("etag");
  if (!total || total <= 8 * 1048576) {
    const response = await request(url, {
      redirect: "error",
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok || !response.body) return false;
    const hash = createHash("sha256");
    let length = 0;
    for await (const chunk of response.body) {
      length += chunk.length;
      if (length > 8 * 1048576)
        throw new Error("Artifact is too large for an unbounded download.");
      hash.update(chunk);
    }
    return hash.digest("hex") === expectedHash;
  }
  if (!Number.isSafeInteger(total) || total <= 0 || !etag)
    throw new Error("Cloudflare artifact has invalid length or ETag.");
  const hash = createHash("sha256");
  // Bound each transfer and retry a failed range, preserving the expected final
  // checksum. A transient connection drop need not restart a 214 MiB download.
  const chunkSize = 8 * 1048576;
  for (let start = 0; start < total; start += chunkSize) {
    const end = Math.min(total - 1, start + chunkSize - 1);
    let bytes;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await request(url, {
          headers: { Range: "bytes=" + start + "-" + end, "If-Match": etag },
          redirect: "error",
          signal: AbortSignal.timeout(60000),
        });
        if (
          response.status !== 206 ||
          response.headers.get("content-range") !==
            "bytes " + start + "-" + end + "/" + total ||
          response.headers.get("etag") !== etag
        )
          throw new Error(
            "Cloudflare artifact changed or returned an invalid range.",
          );
        bytes = Buffer.from(await response.arrayBuffer());
        if (bytes.length !== end - start + 1)
          throw new Error("Incomplete Cloudflare artifact range.");
        break;
      } catch (error) {
        if (attempt === 2) throw error;
        await new Promise((resolve) =>
          setTimeout(resolve, 250 * (attempt + 1)),
        );
      }
    }
    hash.update(bytes);
  }
  return hash.digest("hex") === expectedHash;
}
