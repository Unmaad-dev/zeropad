import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  releaseIdentity,
  requireNewVersion,
  manifestFor,
  sha256,
  validatePlan,
} from "./lib/release.mjs";
import { publishRelease } from "./publish-release.mjs";
const repository = "https://git.checkpointzero.net/coldweather/zeropad";
function fixture() {
  const folder = mkdtempSync(path.join(tmpdir(), "zeropad-release-"));
  const installer = "ZeroPad_0.2.1_x64-setup.exe";
  const signature = Buffer.from(
    "untrusted comment: test\nTEST\ntrusted comment: timestamp:1\tfile:installer\tversion:0.2.1\nTEST\n",
  ).toString("base64");
  const sourceCommit = "a".repeat(40);
  const data = {
    [installer]: Buffer.from("test installer; not a distributable artifact"),
    [installer + ".sig"]: signature,
    "RELEASE-NOTES.md": "Test release",
    "BUILD.json": JSON.stringify({
      sourceCommit,
      workingTreeModified: false,
      version: "0.2.1",
      updaterSigned: true,
    }),
    "update.json": JSON.stringify(
      manifestFor({
        repository,
        tag: "v0.2.1-alpha.1",
        version: "0.2.1",
        installer,
        signature,
        notes: "Test",
        date: "2026-10-12T00:00:00Z",
      }),
    ),
    "SHA256SUMS.txt": "fixture",
  };
  for (const [name, bytes] of Object.entries(data))
    writeFileSync(path.join(folder, name), bytes);
  const plan = {
    repository,
    tag: "v0.2.1-alpha.1",
    version: "0.2.1",
    channel: "alpha",
    installer,
    sourceCommit,
    files: Object.keys(data).map((name) => ({
      name,
      sha256: sha256(readFileSync(path.join(folder, name))),
    })),
  };
  writeFileSync(path.join(folder, "release-plan.json"), JSON.stringify(plan));
  return {
    folder,
    plan,
    cleanup: () => rmSync(folder, { recursive: true, force: true }),
  };
}
test("tag and numeric version must match the selected release channel", () => {
  assert.doesNotThrow(() =>
    releaseIdentity("v0.2.1-alpha.1", "0.2.1", "alpha"),
  );
  for (const tag of [
    "v0.2.0-alpha.1",
    "v0.2.1",
    "v0.2.1-beta.1",
    "v0.2.1-alpha.0",
  ])
    assert.throws(() => releaseIdentity(tag, "0.2.1", "alpha"));
});
test("alpha rebuilds must also advance the installed version", () => {
  assert.throws(() =>
    requireNewVersion("0.2.1", [{ tag_name: "v0.2.1-alpha.1", draft: false }]),
  );
  assert.doesNotThrow(() =>
    requireNewVersion("0.2.2", [{ tag_name: "v0.2.1-alpha.1", draft: false }]),
  );
});
test("manifest refuses unsigned version metadata and insecure download locations", () => {
  assert.throws(() =>
    manifestFor({
      repository: "http://insecure.test",
      installer: "setup.exe",
      signature: "",
      version: "0.2.1",
    }),
  );
  assert.throws(() =>
    manifestFor({
      repository,
      installer: "setup.exe",
      signature: Buffer.from("trusted comment: missing version").toString(
        "base64",
      ),
      version: "0.2.1",
    }),
  );
});
test("artifact tampering and path traversal are rejected before uploading", () => {
  const f = fixture();
  try {
    const read = (n) => readFileSync(path.join(f.folder, n));
    validatePlan(f.plan, read);
    writeFileSync(path.join(f.folder, f.plan.installer), "tampered");
    assert.throws(() => validatePlan(f.plan, read), /checksum/);
    f.plan.files[0].name = "../outside";
    assert.throws(() => validatePlan(f.plan, read), /filename/);
  } finally {
    f.cleanup();
  }
});
test("stage uploads to a draft without publishing or exposing a client token", async () => {
  const f = fixture(),
    calls = [];
  try {
    const request = async (url, options = {}) => {
      calls.push({ url, options });
      const suffix = url.split("/api/v1/repos/coldweather/zeropad")[1];
      const json = (d) =>
        new Response(JSON.stringify(d), {
          headers: { "Content-Type": "application/json" },
        });
      if (suffix === "") return json({ private: false });
      if (suffix.startsWith("/tags/"))
        return json({ commit: { sha: f.plan.sourceCommit } });
      if (suffix.startsWith("/releases?")) return json([]);
      if (suffix.startsWith("/releases/tags/"))
        return new Response("", { status: 404 });
      if (suffix === "/releases" && options.method === "POST") {
        assert.equal(JSON.parse(options.body).draft, true);
        return json({ id: 7, draft: true });
      }
      if (suffix === "/releases/7/assets") return json([]);
      if (suffix.startsWith("/releases/7/assets?"))
        return json({ name: new URL(url).searchParams.get("name") });
      throw new Error("Unexpected request " + url);
    };
    const result = await publishRelease({
      folder: f.folder,
      token: "fixture-token",
      request,
    });
    assert.equal(result.draft, true);
    assert.equal(calls.filter((c) => c.options.method === "PATCH").length, 0);
    assert.ok(
      !readFileSync(path.join(f.folder, "update.json"), "utf8").includes(
        "fixture-token",
      ),
    );
  } finally {
    f.cleanup();
  }
});
test("publication requires exact-installer testing confirmation before network access", async () => {
  const f = fixture();
  try {
    await assert.rejects(
      publishRelease({
        folder: f.folder,
        token: "fixture",
        publish: true,
        request: () => {
          throw new Error("should not call");
        },
      }),
      /confirm-tested/,
    );
  } finally {
    f.cleanup();
  }
});

test("private repositories, wrong tags, and published releases reject uploads", async () => {
  const f = fixture();
  try {
    for (const scenario of ["private", "tag", "published"]) {
      let mutations = 0;
      const request = async (url, options = {}) => {
        if (["POST", "PATCH", "DELETE"].includes(options.method)) mutations++;
        const suffix = String(url).split(
          "/api/v1/repos/coldweather/zeropad",
        )[1];
        const json = (d) => new Response(JSON.stringify(d));
        if (suffix === "") return json({ private: scenario === "private" });
        if (suffix.startsWith("/tags/"))
          return json({
            commit: {
              sha: scenario === "tag" ? "b".repeat(40) : f.plan.sourceCommit,
            },
          });
        if (suffix.startsWith("/releases?")) return json([]);
        if (suffix.startsWith("/releases/tags/"))
          return json({ id: 7, draft: false });
        throw new Error("Unexpected request");
      };
      await assert.rejects(
        publishRelease({ folder: f.folder, token: "fixture", request }),
        scenario === "private"
          ? /public repository/
          : scenario === "tag"
            ? /source commit/
            : /already published/,
      );
      assert.equal(mutations, 0);
    }
  } finally {
    f.cleanup();
  }
});
test("explicit publication verifies anonymous release and manifest access", async () => {
  const f = fixture();
  try {
    let published = false,
      anonymousRelease = false,
      anonymousManifest = false;
    const request = async (url, options = {}) => {
      const value = String(url);
      const suffix = value.split("/api/v1/repos/coldweather/zeropad")[1];
      const json = (d) => new Response(JSON.stringify(d));
      if (suffix === "") return json({ private: false });
      if (suffix?.startsWith("/tags/"))
        return json({ commit: { sha: f.plan.sourceCommit } });
      if (suffix?.startsWith("/releases?")) return json([]);
      if (suffix?.startsWith("/releases/tags/")) {
        if (!published) return new Response("", { status: 404 });
        assert.equal(options.headers?.Authorization, undefined);
        anonymousRelease = true;
        return json({
          assets: [
            {
              name: "update.json",
              browser_download_url:
                repository +
                "/releases/download/" +
                f.plan.tag +
                "/update.json",
            },
          ],
        });
      }
      if (suffix === "/releases" && options.method === "POST") {
        assert.equal(JSON.parse(options.body).draft, true);
        return json({ id: 7, draft: true });
      }
      if (suffix === "/releases/7/assets") return json([]);
      if (suffix?.startsWith("/releases/7/assets?"))
        return json({ name: new URL(value).searchParams.get("name") });
      if (suffix === "/releases/7" && options.method === "PATCH") {
        assert.deepEqual(JSON.parse(options.body), { draft: false });
        published = true;
        return json({ id: 7, draft: false });
      }
      if (value.endsWith("/update.json")) {
        assert.equal(options.headers?.Authorization, undefined);
        anonymousManifest = true;
        return new Response(readFileSync(path.join(f.folder, "update.json")));
      }
      throw new Error("Unexpected request " + value);
    };
    const result = await publishRelease({
      folder: f.folder,
      token: "fixture",
      publish: true,
      confirmed: true,
      request,
    });
    assert.equal(result.draft, false);
    assert.ok(published && anonymousRelease && anonymousManifest);
  } finally {
    f.cleanup();
  }
});

test("resuming a draft checks every existing asset and rejects remote tampering", async () => {
  const f = fixture();
  try {
    for (const tampered of [false, true]) {
      let uploads = 0,
        downloads = 0;
      const request = async (url, options = {}) => {
        const value = String(url);
        const suffix = value.split("/api/v1/repos/coldweather/zeropad")[1];
        const json = (d) => new Response(JSON.stringify(d));
        if (suffix === "") return json({ private: false });
        if (suffix?.startsWith("/tags/"))
          return json({ commit: { sha: f.plan.sourceCommit } });
        if (suffix?.startsWith("/releases?")) return json([]);
        if (suffix?.startsWith("/releases/tags/"))
          return json({ id: 7, draft: true });
        if (suffix === "/releases/7/assets")
          return json(
            f.plan.files.map((file) => ({
              name: file.name,
              browser_download_url:
                repository +
                "/releases/download/" +
                f.plan.tag +
                "/" +
                file.name,
            })),
          );
        if (options.method === "POST") {
          uploads++;
          throw new Error("No upload expected");
        }
        if (value.startsWith(repository + "/releases/download/")) {
          downloads++;
          const name = new URL(value).pathname.split("/").pop();
          return new Response(
            tampered && name === f.plan.installer
              ? Buffer.from("remote tampering")
              : readFileSync(path.join(f.folder, name)),
          );
        }
        throw new Error("Unexpected request");
      };
      const task = publishRelease({
        folder: f.folder,
        token: "fixture",
        request,
      });
      if (tampered) await assert.rejects(task, /Draft asset differs/);
      else {
        assert.equal((await task).draft, true);
        assert.equal(downloads, f.plan.files.length);
      }
      assert.equal(uploads, 0);
    }
  } finally {
    f.cleanup();
  }
});
