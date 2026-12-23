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
const repository = "https://github.com/Unmaad-dev/zeropad";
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
const API = "https://api.github.com/repos/Unmaad-dev/zeropad";
const UPLOADS = "https://uploads.github.com/repos/Unmaad-dev/zeropad";
const FILES = "https://release-assets.githubusercontent.com/fixture/";
/**
 * A small in-memory GitHub: releases, draft assets behind authenticated redirects,
 * and anonymous public downloads. Every request is recorded.
 */
function fakeGithub(f, options = {}) {
  const state = {
    calls: [],
    mutations: 0,
    releases: options.releases ?? [],
    assets: options.assets ?? [],
    published: false,
  };
  const json = (d, status = 200) =>
    new Response(JSON.stringify(d), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  const bytes = (name) =>
    options.remote?.(name) ?? readFileSync(path.join(f.folder, name));
  state.request = async (url, init = {}) => {
    const value = String(url),
      method = init.method ?? "GET",
      auth = init.headers?.Authorization;
    state.calls.push({ url: value, method, auth });
    if (method !== "GET") state.mutations++;
    if (value.startsWith(FILES)) {
      assert.equal(auth, undefined, "tokens never reach the file host");
      return new Response(bytes(value.slice(FILES.length)));
    }
    if (value.startsWith(repository + "/releases/download/")) {
      assert.equal(auth, undefined);
      return new Response(null, {
        status: 302,
        headers: { location: FILES + value.split("/").pop() },
      });
    }
    if (value.startsWith(UPLOADS + "/releases/7/assets?")) {
      assert.equal(auth, "Bearer fixture");
      const name = new URL(value).searchParams.get("name");
      const asset = {
        id: state.assets.length + 1,
        name,
        url: API + "/releases/assets/" + (state.assets.length + 1),
      };
      state.assets.push(asset);
      return json(asset, 201);
    }
    const suffix = value.startsWith(API) ? value.slice(API.length) : null;
    if (suffix === null) throw new Error("Unexpected request " + value);
    if (suffix === "") return json({ private: options.private ?? false });
    if (suffix.startsWith("/commits/"))
      return json({ sha: options.tagSha ?? f.plan.sourceCommit });
    if (suffix.startsWith("/releases?")) return json(state.releases);
    if (suffix === "/releases" && method === "POST") {
      const body = JSON.parse(init.body);
      assert.equal(body.draft, true);
      const release = { id: 7, draft: true, tag_name: body.tag_name };
      state.releases.push(release);
      return json(release, 201);
    }
    if (suffix.startsWith("/releases/7/assets?")) return json(state.assets);
    if (suffix.startsWith("/releases/assets/")) {
      assert.equal(auth, "Bearer fixture");
      assert.equal(init.headers.Accept, "application/octet-stream");
      const asset = state.assets.find(
        (a) => String(a.id) === suffix.split("/").pop(),
      );
      return new Response(null, {
        status: 302,
        headers: { location: FILES + asset.name },
      });
    }
    if (suffix === "/releases/7" && method === "PATCH") {
      assert.equal(JSON.parse(init.body).draft, false);
      state.published = true;
      return json({ id: 7, draft: false });
    }
    if (suffix.startsWith("/releases/tags/")) {
      assert.equal(auth, undefined, "public release is read anonymously");
      if (!state.published) return json({ message: "Not Found" }, 404);
      return json({
        assets: state.assets.map((a) => ({
          name: a.name,
          browser_download_url:
            repository + "/releases/download/" + f.plan.tag + "/" + a.name,
        })),
      });
    }
    throw new Error("Unexpected request " + value);
  };
  return state;
}
test("stage uploads to a draft without publishing or exposing a client token", async () => {
  const f = fixture();
  try {
    const github = fakeGithub(f);
    const result = await publishRelease({
      folder: f.folder,
      token: "fixture",
      request: github.request,
    });
    assert.equal(result.draft, true);
    assert.equal(result.url, repository + "/releases/tag/" + f.plan.tag);
    assert.equal(github.calls.filter((c) => c.method === "PATCH").length, 0);
    assert.deepEqual(
      github.assets.map((a) => a.name),
      f.plan.files.map((file) => file.name),
    );
    assert.ok(
      !readFileSync(path.join(f.folder, "update.json"), "utf8").includes(
        "fixture",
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
test("only github.com repositories are accepted", async () => {
  const f = fixture();
  try {
    f.plan.repository = "https://git.checkpointzero.net/coldweather/zeropad";
    writeFileSync(
      path.join(f.folder, "release-plan.json"),
      JSON.stringify(f.plan),
    );
    await assert.rejects(
      publishRelease({
        folder: f.folder,
        token: "fixture",
        request: () => {
          throw new Error("should not call");
        },
      }),
    );
  } finally {
    f.cleanup();
  }
});
test("private repositories, wrong tags, and published releases reject uploads", async () => {
  const f = fixture();
  try {
    for (const scenario of ["private", "tag", "published"]) {
      const github = fakeGithub(f, {
        private: scenario === "private",
        tagSha: scenario === "tag" ? "b".repeat(40) : undefined,
        releases:
          scenario === "published"
            ? [{ id: 7, draft: false, tag_name: f.plan.tag }]
            : [],
      });
      await assert.rejects(
        publishRelease({
          folder: f.folder,
          token: "fixture",
          request: github.request,
        }),
        scenario === "private"
          ? /public repository/
          : scenario === "tag"
            ? /source commit/
            : /already published/,
      );
      assert.equal(github.mutations, 0);
    }
  } finally {
    f.cleanup();
  }
});
test("explicit publication verifies anonymous release and manifest access", async () => {
  const f = fixture();
  try {
    const github = fakeGithub(f);
    const result = await publishRelease({
      folder: f.folder,
      token: "fixture",
      publish: true,
      confirmed: true,
      request: github.request,
    });
    assert.equal(result.draft, false);
    assert.ok(github.published);
    const after = github.calls.slice(
      github.calls.findIndex((c) => c.method === "PATCH") + 1,
    );
    assert.ok(after.some((c) => c.url.includes("/releases/tags/")));
    assert.ok(after.some((c) => c.url === FILES + "update.json"));
    assert.ok(after.every((c) => c.auth === undefined));
  } finally {
    f.cleanup();
  }
});
test("resuming a draft checks every existing asset and rejects remote tampering", async () => {
  const f = fixture();
  try {
    for (const tampered of [false, true]) {
      const github = fakeGithub(f, {
        releases: [{ id: 7, draft: true, tag_name: f.plan.tag }],
        assets: f.plan.files.map((file, i) => ({
          id: i + 1,
          name: file.name,
          url: API + "/releases/assets/" + (i + 1),
        })),
        remote: (name) =>
          tampered && name === f.plan.installer
            ? Buffer.from("remote tampering")
            : undefined,
      });
      const task = publishRelease({
        folder: f.folder,
        token: "fixture",
        request: github.request,
      });
      if (tampered) await assert.rejects(task, /Draft asset differs/);
      else {
        assert.equal((await task).draft, true);
        assert.equal(
          github.calls.filter((c) => c.url.startsWith(FILES)).length,
          f.plan.files.length,
        );
      }
      assert.equal(github.mutations, 0);
    }
  } finally {
    f.cleanup();
  }
});
test("downloads never follow redirects away from GitHub", async () => {
  const f = fixture();
  try {
    const github = fakeGithub(f, {
      releases: [{ id: 7, draft: true, tag_name: f.plan.tag }],
      assets: [
        { id: 1, name: f.plan.installer, url: API + "/releases/assets/1" },
      ],
    });
    const request = async (url, init) =>
      String(url).startsWith(API + "/releases/assets/")
        ? new Response(null, {
            status: 302,
            headers: { location: "https://evil.test/" + f.plan.installer },
          })
        : github.request(url, init);
    await assert.rejects(
      publishRelease({ folder: f.folder, token: "fixture", request }),
      /Untrusted release download host/,
    );
  } finally {
    f.cleanup();
  }
});

import { storageUrl } from "./lib/release-storage.mjs";
import { uploadR2 } from "./lib/r2-release.mjs";
const storage = {
  provider: "r2",
  bucket: "zeropad-releases",
  publicUrl: "https://downloads.checkpointzero.net/zeropad",
};

test("R2 paths reject credentials, HTTP, query strings and traversal", () => {
  assert.equal(
    storageUrl(storage, "v0.2.1-alpha.1", "setup.exe"),
    storage.publicUrl + "/v0.2.1-alpha.1/setup.exe",
  );
  for (const publicUrl of [
    "http://downloads.test",
    "https://user:pass@downloads.test",
    "https://downloads.test?token=secret",
    "https://downloads.test/%2e%2e/other",
  ])
    assert.throws(() =>
      storageUrl({ ...storage, publicUrl }, "v0.2.1-alpha.1", "setup.exe"),
    );
  assert.throws(() => storageUrl(storage, "../escape", "setup.exe"));
  assert.throws(() => storageUrl(storage, "v0.2.1-alpha.1", "../setup.exe"));
});

test("existing R2 artifacts are verified and never overwritten", async () => {
  const file = { name: "setup.exe", sha256: sha256(Buffer.from("verified")) };
  for (const valid of [true, false]) {
    const request = async (url, options) =>
      new Response(
        options?.method === "HEAD" ? null : valid ? "verified" : "changed",
      );
    const result = uploadR2({
      storage,
      tag: "v0.2.1-alpha.1",
      file,
      folder: ".",
      request,
    });
    if (valid)
      assert.equal(
        await result,
        storageUrl(storage, "v0.2.1-alpha.1", file.name),
      );
    else await assert.rejects(result, /refusing to overwrite/);
  }
});

test("R2 mirroring is verified before GitHub receives any attachment and never gets the token", async () => {
  const f = fixture();
  try {
    f.plan.storage = storage;
    writeFileSync(
      path.join(f.folder, "release-plan.json"),
      JSON.stringify(f.plan),
    );
    let storageVerified = 0;
    const github = fakeGithub(f);
    const request = async (url, init = {}) => {
      if (String(url).startsWith(UPLOADS))
        assert.equal(storageVerified, f.plan.files.length);
      return github.request(url, init);
    };
    const result = await publishRelease({
      folder: f.folder,
      token: "fixture",
      request,
      uploadStorage: async ({ file, request: storageRequest }) => {
        assert.ok(file.sha256);
        assert.equal(storageRequest, request);
        storageVerified++;
      },
    });
    assert.equal(result.draft, true);
    // GitHub holds every file, including the installer the updater downloads.
    assert.ok(github.assets.some((a) => a.name === f.plan.installer));
    const manifest = JSON.parse(
      readFileSync(path.join(f.folder, "update.json")),
    );
    assert.ok(
      manifest.platforms["windows-x86_64"].url.startsWith(
        repository + "/releases/download/",
      ),
    );
  } finally {
    f.cleanup();
  }
});

test("failed R2 verification cannot attach downloads or publish the draft", async () => {
  const f = fixture();
  try {
    f.plan.storage = storage;
    writeFileSync(
      path.join(f.folder, "release-plan.json"),
      JSON.stringify(f.plan),
    );
    const github = fakeGithub(f);
    await assert.rejects(
      publishRelease({
        folder: f.folder,
        token: "fixture",
        request: github.request,
        publish: true,
        confirmed: true,
        uploadStorage: async () => {
          throw new Error("checksum failed");
        },
      }),
      /checksum/,
    );
    assert.equal(github.mutations, 1); // Only the empty draft may exist.
    assert.equal(github.assets.length, 0);
  } finally {
    f.cleanup();
  }
});

import { verifyPublicAsset } from "./lib/download-asset.mjs";
test("ranged Cloudflare verification retries interrupted parts and hashes the complete file", async () => {
  const bytes = Buffer.alloc(9 * 1048576, 42),
    etag = '"fixture"';
  let failures = 0,
    ranges = 0;
  const request = async (url, options) => {
    if (options.method === "HEAD")
      return new Response(null, {
        headers: { "content-length": String(bytes.length), etag },
      });
    assert.equal(options.headers["If-Match"], etag);
    const [, start, end] = /bytes=(\d+)-(\d+)/
      .exec(options.headers.Range)
      .map(Number);
    ranges++;
    if (failures++ === 0) throw new Error("connection interrupted");
    return new Response(bytes.subarray(start, end + 1), {
      status: 206,
      headers: {
        etag,
        "content-range": "bytes " + start + "-" + end + "/" + bytes.length,
      },
    });
  };
  assert.equal(
    await verifyPublicAsset(
      "https://downloads.test/setup.exe",
      sha256(bytes),
      request,
    ),
    true,
  );
  assert.equal(ranges, 3);
});
test("a changed Cloudflare object or payload fails verification", async () => {
  const bytes = Buffer.alloc(9 * 1048576, 42);
  const request = async (url, options) => {
    if (options.method === "HEAD")
      return new Response(null, {
        headers: { "content-length": String(bytes.length), etag: '"original"' },
      });
    return new Response(null, { status: 412 });
  };
  await assert.rejects(
    verifyPublicAsset(
      "https://downloads.test/setup.exe",
      sha256(bytes),
      request,
    ),
    /changed|invalid range/,
  );
  const small = async (url, options) =>
    options.method === "HEAD"
      ? new Response(null, {
          headers: { "content-length": "7", etag: '"small"' },
        })
      : new Response("altered");
  assert.equal(
    await verifyPublicAsset(
      "https://downloads.test/file",
      sha256(Buffer.from("correct")),
      small,
    ),
    false,
  );
});
test("R2 existence probes never request the canonical download URL", async () => {
  const file = { name: "setup.exe", sha256: sha256(Buffer.from("verified")) };
  const probes = [];
  const request = async (url, options) => {
    if (options.method === "HEAD") {
      probes.push(String(url));
      assert.ok(new URL(url).searchParams.get("zeropad_probe"));
      return new Response(null);
    }
    assert.equal(String(url), storageUrl(storage, "v0.2.1-alpha.1", file.name));
    return new Response("verified");
  };
  for (let i = 0; i < 2; i++)
    await uploadR2({
      storage,
      tag: "v0.2.1-alpha.1",
      file,
      folder: ".",
      request,
    });
  assert.notEqual(probes[0], probes[1]);
});
