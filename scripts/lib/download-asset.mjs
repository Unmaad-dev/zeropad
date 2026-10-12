import fs from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { sha256 } from "./release.mjs";

export async function verifyAsset(url, headers, expectedHash, request) {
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
        "--fail",
        "--silent",
        "--show-error",
        "--retry",
        "2",
        "--retry-all-errors",
        "--max-time",
        "300",
        "--output",
        file,
        url.toString(),
      ],
      { input: config, encoding: "utf8", windowsHide: true },
    );
    if (result.error || result.status !== 0)
      throw new Error(
        "Could not verify a draft attachment. Retry staging after checking your connection.",
      );
    const hash = createHash("sha256");
    for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
    return hash.digest("hex") === expectedHash;
  } finally {
    fs.rmSync(file, { force: true });
    fs.rmdirSync(folder);
  }
}
