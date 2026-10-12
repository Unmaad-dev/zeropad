import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sections = [
  "ZeroPad bundled third-party notices",
  "Generated from the locked dependency versions. Includes additional native build dependencies for completeness.",
  readFileSync(path.join(root, "THIRD_PARTY.md"), "utf8"),
];
let count = 0;
function append(name, version, license, repository, directory) {
  const notices = readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /^(licen[sc]e|copying|notice|copyright)([._-]|$)/i.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort();
  sections.push(
    "\n" + "=".repeat(72),
    name + " " + version,
    "License: " + (license ?? "See upstream source"),
    "Source: " + (repository ?? "See package registry"),
  );
  if (notices.length) {
    for (const name of notices)
      sections.push(
        "File: " + name,
        readFileSync(path.join(directory, name), "utf8"),
      );
  } else {
    sections.push(
      "This package does not ship a top-level license text. The license identifier and upstream source are recorded above.",
    );
  }
  count++;
}
const lock = JSON.parse(
  readFileSync(path.join(root, "package-lock.json"), "utf8"),
);
for (const [location, locked] of Object.entries(lock.packages)) {
  if (!location || locked.dev) continue;
  const directory = path.join(root, location);
  const manifestPath = path.join(directory, "package.json");
  if (!existsSync(manifestPath)) continue;
  const pkg = JSON.parse(readFileSync(manifestPath, "utf8"));
  append(
    pkg.name,
    pkg.version,
    pkg.license,
    typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url,
    directory,
  );
}
const metadata = JSON.parse(
  execFileSync("cargo", ["metadata", "--locked", "--format-version", "1"], {
    cwd: root,
    maxBuffer: 20 * 1024 * 1024,
    encoding: "utf8",
  }),
);
for (const pkg of metadata.packages) {
  if (!pkg.source) continue;
  append(
    pkg.name,
    pkg.version,
    pkg.license,
    pkg.repository,
    path.dirname(pkg.manifest_path),
  );
}
sections.push(
  "\n" + "=".repeat(72),
  "ViGEmBus 1.22.0",
  readFileSync(
    path.join(root, "src-tauri/vendor/ViGEmBus-LICENSE.txt"),
    "utf8",
  ),
);
writeFileSync(
  path.join(root, "src-tauri/vendor/DEPENDENCY-LICENSES.txt"),
  sections.join("\n") + "\n",
  "utf8",
);
console.log(
  "Collected notices for " +
    count +
    " locked dependencies, including the bundled fonts and Xbox driver.",
);
