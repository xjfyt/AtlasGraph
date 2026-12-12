import { test } from "node:test";
import { desktopMatrix } from "../scripts/collect-bundles.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../scripts/check-release.mjs", import.meta.url));
const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const tag = "v" + version;
const hash = name => createHash("sha256").update(name).digest("hex");
const asset = name => ({ name, state: "uploaded", size: 1024, digest: "sha256:" + hash(name) });

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "atlasgraph-check-release-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const names = [`AtlasGraph-web_${version}.zip`, `AtlasGraph-neo4j_${version}_arm64-v8a.apk`, `AtlasGraph-neo4j_${version}_x86_64.apk`];
  for (const engine of ["neo4j", "kuzu", "lbug", "neo4j_kuzu", "neo4j_lbug"]) {
    const prefix = "AtlasGraph-" + engine;
    for (const end of ["aarch64.dmg", "amd64.deb", "arm64.deb", "amd64.AppImage", "aarch64.AppImage"]) {
      names.push(`${prefix}_${version}_${end}`);
    }
    for (const arch of ["x86_64", "aarch64"]) names.push(`${prefix}-${version}-1.${arch}.rpm`);
    for (const arch of engine === "neo4j" ? ["x64", "arm64"] : ["x64"]) {
      names.push(`${prefix}_${version}_${arch}_en-US.msi`, `${prefix}_${version}_${arch}-setup.exe`,
        `AtlasGraph-standalone-${engine}-windows-${arch === "x64" ? "x86_64" : "arm64"}.exe`);
    }
  }
  const draft = { tagName: tag, isDraft: true, assets: names.map(asset) };
  function run(release, arg = tag) {
    writeFileSync(join(dir, "assets.json"), JSON.stringify(release));
    return spawnSync(process.execPath, [script, arg, "assets.json"], {cwd: dir, encoding:"utf8"});
  }
  return { run, draft, names, sums: join(dir, "SHA256SUMS") };
}

test("all 56 release assets yield a stable SHA256SUMS even on draft retries", t => {
  const { run, draft, names, sums } = fixture(t);
  assert.equal(new Set(names).size, 56);
  const expected = names.sort().map(name => hash(name) + "  " + name + "\n").join("");
  for (const assets of [draft.assets, [asset("SHA256SUMS"), ...draft.assets.slice().reverse()]]) {
    const result = run({ ...draft, assets });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(readFileSync(sums, "utf8"), expected);
  }
});

test("incorrect versions, published tags, missing, duplicate or unrecognized files block release", t => {
  const { run, draft, sums } = fixture(t);
  assert.match(run({ ...draft, isDraft: false }).stderr, /draft release/);
  assert.match(run({ ...draft, tagName: "v0.0.0" }).stderr, /must match/);
  assert.match(run({ ...draft, tagName: "v0.0.0" }, "v0.0.0").stderr, /must match/);
  for (const [assets, error] of [
    [draft.assets.slice(1), /Missing assets/],
    [[...draft.assets, draft.assets[0]], /Duplicate asset/],
    [[...draft.assets, asset("helper.exe")], /Unexpected asset/],
    [[asset("AtlasGraph-web_0.0.1.zip"), ...draft.assets.slice(1)], /Unexpected asset/],
  ]) assert.match(run({ ...draft, assets }).stderr, error);
  assert.ok(!existsSync(sums));
});

test("zero bytes, partial uploads, absent digests and malformed SHA-256 are rejected", t => {
  const { run, draft, sums } = fixture(t);
  for (const bad of [{ size: 0 }, { size: -1 }, { state: "starter" }, { digest: null }, { digest: "sha256:abcd" },
    { digest: "sha256:" + "z".repeat(64) }, { digest: "sha512:" + "0".repeat(64) }]) {
    const assets = [{ ...draft.assets[0], ...bad }, ...draft.assets.slice(1)];
    assert.match(run({ ...draft, assets }).stderr, /Incomplete upload|invalid SHA-256/);
  }
  assert.ok(!existsSync(sums));
});

test("draft recovery schedules only missing or incomplete desktop groups", t => {
  const { draft } = fixture(t);
  assert.equal(desktopMatrix().length, 21);
  assert.deepEqual(desktopMatrix(draft.assets), []);
  const missing = draft.assets.filter(a => a.name !== "AtlasGraph-standalone-kuzu-windows-x86_64.exe");
  assert.deepEqual(desktopMatrix(missing), [{ platform:"windows-latest", features:"kuzu" }]);
  missing.find(a => a.name.endsWith("_arm64_en-US.msi")).digest = "";
  assert.deepEqual(desktopMatrix(missing), [
    { platform:"windows-latest", features:"kuzu" }, { platform:"windows-11-arm", features:"neo4j" }
  ]);
});
