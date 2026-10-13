import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { releaseIdentity, manifestFor, sha256 } from "./lib/release.mjs";
const { values } = parseArgs({
  options: { tag: { type: "string" }, notes: { type: "string" } },
});
if (!values.tag || !values.notes)
  throw new Error(
    "Usage: npm run release:prepare -- --tag v0.2.3-alpha.1 --notes docs/releases/v0.2.3-alpha.1.md",
  );
const read = (p) => fs.readFileSync(p, "utf8");
const pkg = JSON.parse(read("package.json")),
  tauri = JSON.parse(read("src-tauri/tauri.conf.json"));
const config = JSON.parse(read("release.config.json"));
releaseIdentity(values.tag, pkg.version, config.channel);
const rust = /^version\s*=\s*"([^"]+)"/m.exec(
  read("src-tauri/Cargo.toml"),
)?.[1];
if (
  pkg.version !== tauri.version ||
  pkg.version !== rust ||
  pkg.version !== JSON.parse(read("package-lock.json")).version
)
  throw new Error("Package versions disagree.");
const notes = read(values.notes).trim();
if (!notes || /\bTODO\b|\[fill/i.test(notes))
  throw new Error("Write reviewed release notes first.");
function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    stdio: capture ? "pipe" : "inherit",
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.error || result.status !== 0)
    throw new Error("Release command failed: " + command);
  return capture ? result.stdout.trim() : "";
}
if (run("git", ["status", "--porcelain"], true))
  throw new Error("Release from a clean, reviewed source commit.");
const sourceCommit = run("git", ["rev-parse", "HEAD"], true);
if (run("git", ["rev-parse", values.tag + "^{commit}"], true) !== sourceCommit)
  throw new Error("Tag must point at this source commit.");
if (!process.env.TAURI_SIGNING_PRIVATE_KEY)
  throw new Error(
    "Load your updater signing key first; see docs/RELEASING.md.",
  );
const folder = path.resolve("releases", values.tag);
if (fs.existsSync(folder))
  throw new Error("Release folder already exists; refusing to replace it.");
run("powershell.exe", [
  "-NoProfile",
  "-ExecutionPolicy",
  "Bypass",
  "-File",
  "scripts/prepare-windows.ps1",
]);
run(process.execPath, [
  "node_modules/@tauri-apps/cli/tauri.js",
  "build",
  "--config",
  "src-tauri/tauri.testing.conf.json",
  "--config",
  "src-tauri/tauri.release.conf.json",
]);
if (run("git", ["status", "--porcelain"], true))
  throw new Error(
    "Build changed source; review and rebuild from a clean commit.",
  );
const installer = "ZeroPad_" + pkg.version + "_x64-setup.exe";
const source = path.resolve("target/release/bundle/nsis", installer);
if (fs.statSync(source).size < 50_000_000)
  throw new Error("Expected the full offline installer.");
const signature = read(source + ".sig").trim();
const manifest = manifestFor({
  repository: config.repository,
  version: pkg.version,
  tag: values.tag,
  installer,
  signature,
  notes,
  date: new Date().toISOString(),
});
fs.mkdirSync(folder, { recursive: true });
fs.copyFileSync(source, path.join(folder, installer));
fs.copyFileSync(source + ".sig", path.join(folder, installer + ".sig"));
fs.copyFileSync("docs/TESTING.md", path.join(folder, "TESTING.md"));
fs.writeFileSync(path.join(folder, "RELEASE-NOTES.md"), notes + "\n");
fs.writeFileSync(
  path.join(folder, "update.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
fs.writeFileSync(
  path.join(folder, "BUILD.json"),
  JSON.stringify(
    {
      product: "ZeroPad",
      version: pkg.version,
      architecture: "x64",
      channel: config.channel,
      tag: values.tag,
      sourceCommit,
      workingTreeModified: false,
      createdUtc: manifest.pub_date,
      updaterSigned: true,
      authenticodeSigned: false,
      webview: "Microsoft WebView2 Evergreen offline installer",
      outputDriver: "ViGEmBus 1.22.0",
    },
    null,
    2,
  ) + "\n",
);
let names = fs.readdirSync(folder);
fs.writeFileSync(
  path.join(folder, "SHA256SUMS.txt"),
  names
    .map((n) => sha256(fs.readFileSync(path.join(folder, n))) + "  " + n)
    .join("\n") + "\n",
);
names = fs.readdirSync(folder);
fs.writeFileSync(
  path.join(folder, "release-plan.json"),
  JSON.stringify(
    {
      repository: config.repository,
      ...(config.storage ? { storage: config.storage } : {}),
      version: pkg.version,
      tag: values.tag,
      channel: config.channel,
      sourceCommit,
      installer,
      files: names.map((name) => ({
        name,
        sha256: sha256(fs.readFileSync(path.join(folder, name))),
      })),
    },
    null,
    2,
  ) + "\n",
);
console.log("Prepared signed release: " + folder);
console.log(
  "Test this exact installer before publishing. Updater signing is separate from Windows Authenticode.",
);
