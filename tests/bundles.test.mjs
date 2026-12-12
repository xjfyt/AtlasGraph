import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "atlasgraph-bundles-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "scripts"));
  copyFileSync(new URL("../scripts/collect-bundles.mjs", import.meta.url), join(root, "scripts/collect-bundles.mjs"));
  writeFileSync(join(root, "package.json"), '{"version":"0.2.0"}');
  const output = join(root, "release-assets");
  const add = (name, contents = "package") => {
    const file = join(root, "src-tauri/target/release", name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, contents);
  };
  const run = (platform, features) => spawnSync(process.execPath, ["scripts/collect-bundles.mjs", platform, features],
    { cwd: root, encoding: "utf8" });
  return { add, run, output };
}

function executable(arm) {
  const exe = Buffer.alloc(128);
  exe.write("MZ");
  exe.writeUInt32LE(80, 0x3c);
  exe.write("PE", 80);
  exe.writeUInt16LE(arm ? 0xaa64 : 0x8664, 84);
  return exe;
}

for (const [platform, packages] of [
  ["macos-latest", ["dmg/AtlasGraph_0.2.0_aarch64.dmg"]],
  ["ubuntu-24.04", ["deb/AtlasGraph_0.2.0_amd64.deb", "rpm/AtlasGraph-0.2.0-1.x86_64.rpm", "appimage/AtlasGraph_0.2.0_amd64.AppImage"]],
  ["ubuntu-24.04-arm", ["deb/AtlasGraph_0.2.0_arm64.deb", "rpm/AtlasGraph-0.2.0-1.aarch64.rpm", "appimage/AtlasGraph_0.2.0_aarch64.AppImage"]],
  ["windows-latest", ["msi/AtlasGraph_0.2.0_x64_en-US.msi", "nsis/AtlasGraph_0.2.0_x64-setup.exe"]],
  ["windows-11-arm", ["msi/AtlasGraph_0.2.0_arm64_en-US.msi", "nsis/AtlasGraph_0.2.0_arm64-setup.exe"]],
]) {
  test(platform + " collects just this variant's complete desktop release", (t) => {
    const { add, run, output } = fixture(t);
    const armWindows = platform === "windows-11-arm";
    const features = armWindows ? "neo4j" : "neo4j,lbug";
    const variant = armWindows ? "neo4j" : "neo4j_lbug";
    const expected = packages.map(name => name.split("/")[1].replace("AtlasGraph", "AtlasGraph-" + variant));
    for (const name of packages) add("bundle/" + name);
    if (platform.startsWith("windows")) {
      add("atlas-graph.exe", executable(armWindows));
      expected.push(`AtlasGraph-standalone-${variant}-windows-${armWindows ? "arm64" : "x86_64"}.exe`);
    }
    add("bundle/appimage/linuxdeploy-x86_64.AppImage");
    add("bundle/nsis/AtlasGraph_0.1.7_x64-setup.exe");
    add("bundle/msi/AtlasGraph_0.2.0_x64_en-US.msi.sig");
    add("bundle/macos/AtlasGraph.app/Contents/MacOS/atlas-graph");
    const result = run(platform, features);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(output).sort(), expected.sort());
  });
}

test("wrong architecture, incomplete bundles and empty releases never get staged", (t) => {
  const { add, run, output } = fixture(t);
  const windows = () => run("windows-11-arm", "neo4j");
  assert.notEqual(windows().status, 0);
  add("bundle/msi/AtlasGraph_0.2.0_arm64_en-US.msi");
  add("bundle/nsis/AtlasGraph_0.2.0_x64-setup.exe");
  add("atlas-graph.exe", executable(true));
  assert.match(windows().stderr, /Missing or empty release file/);
  add("bundle/nsis/AtlasGraph_0.2.0_arm64-setup.exe", "");
  assert.match(windows().stderr, /Missing or empty release file/);
  add("bundle/nsis/AtlasGraph_0.2.0_arm64-setup.exe");
  add("atlas-graph.exe", executable(false));
  assert.match(windows().stderr, /wrong architecture/);
  assert.notEqual(run("windows-11-arm", "lbug").status, 0);
  assert.notEqual(run("unknown", "neo4j").status, 0);
  assert.notEqual(run("macos-latest", "lbug,kuzu").status, 0);
  assert.ok(!existsSync(output));
});

test("never mix previous outputs with new assets", (t) => {
  const { add, run, output } = fixture(t);
  add("bundle/dmg/AtlasGraph_0.2.0_aarch64.dmg");
  mkdirSync(output);
  writeFileSync(join(output, "other.txt"), "keep");
  assert.match(run("macos-latest", "kuzu").stderr, /clean release-assets/);
  assert.deepEqual(readdirSync(output), ["other.txt"]);
});
