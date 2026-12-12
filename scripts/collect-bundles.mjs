// Run once per desktop release job, after Tauri finishes packaging.
import { constants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const release = join(root, "src-tauri/target/release");
const output = join(root, "release-assets");
export const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (!/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(version)) throw new Error("Invalid package version");
const variants = ["neo4j", "lbug", "kuzu", "neo4j,lbug", "neo4j,kuzu"];

function plan(platform, features) {
  if (!variants.includes(features)) throw new Error("Unsupported features: " + features);
  if (platform === "windows-11-arm" && features !== "neo4j") throw new Error("Windows ARM64 supports only neo4j");

  const variant = features.replaceAll(",", "_");
  const files = [];
  function bundle(folder, suffix) {
    files.push([join(release, "bundle", folder, "AtlasGraph" + suffix), "AtlasGraph-" + variant + suffix]);
  }

  // Match Tauri's exact product, version and architecture. Do not glob the
  // staging folders, which also contain helpers, unpacked apps and installers.
  switch (platform) {
    case "macos-latest":
      bundle("dmg", `_${version}_aarch64.dmg`);
      break;
    case "ubuntu-24.04":
    case "ubuntu-24.04-arm": {
      const arm = platform === "ubuntu-24.04-arm";
      bundle("deb", `_${version}_${arm ? "arm64" : "amd64"}.deb`);
      bundle("rpm", `-${version}-1.${arm ? "aarch64" : "x86_64"}.rpm`);
      bundle("appimage", `_${version}_${arm ? "aarch64" : "amd64"}.AppImage`);
      break;
    }
    case "windows-latest":
    case "windows-11-arm": {
      const arm = platform === "windows-11-arm";
      const arch = arm ? "arm64" : "x64";
      bundle("msi", `_${version}_${arch}_en-US.msi`);
      bundle("nsis", `_${version}_${arch}-setup.exe`);
      files.push([join(release, "atlas-graph.exe"), `AtlasGraph-standalone-${variant}-windows-${arm ? "arm64" : "x86_64"}.exe`]);
      break;
    }
    default:
      throw new Error("Unsupported platform: " + platform);
  }
  return files;
}

// A partially uploaded variant must be rebuilt as a single group. Windows
// ARM64 only supports Neo4j because both embedded engines assume AMD64 on MSVC.
export function desktopMatrix(assets = []) {
  const ready = new Set(assets.filter(a => a.state === "uploaded" && a.size > 0 &&
    /^sha256:[a-f0-9]{64}$/i.test(a.digest)).map(a => a.name));
  const jobs = [];
  for (const platform of ["macos-latest", "ubuntu-24.04", "ubuntu-24.04-arm", "windows-latest", "windows-11-arm"]) {
    for (const features of platform === "windows-11-arm" ? ["neo4j"] : variants) {
      if (plan(platform, features).some(([, name]) => !ready.has(name))) jobs.push({ platform, features });
    }
  }
  return jobs;
}

export function desktopNames() {
  return desktopMatrix().flatMap(({platform, features}) => plan(platform, features).map(([, name]) => name));
}

function checkFile(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size) throw new Error("Missing or empty release file: " + file);
  return stat.size;
}

// Only the standalone binary has no architecture in its input name.
// NSIS launchers themselves may be x86 even when packaging an ARM64 app.
function checkStandalone(file, platform) {
  const exe = readFileSync(file);
  const offset = exe.length >= 64 ? exe.readUInt32LE(0x3c) : 0;
  const machine = platform === "windows-11-arm" ? 0xaa64 : 0x8664;
  if (exe.toString("ascii", 0, 2) !== "MZ" || offset < 64 || offset + 6 > exe.length ||
      exe.readUInt32LE(offset) !== 0x4550 || exe.readUInt16LE(offset + 4) !== machine) {
    throw new Error("Invalid standalone executable or wrong architecture for " + platform);
  }
}

if (import.meta.filename === process.argv[1]) {
  const [platform, features, ...extra] = process.argv.slice(2);
  if (!features || extra.length) throw new Error("Expected <platform> <features>, e.g. ubuntu-24.04 neo4j,lbug");
  const files = plan(platform, features);
  for (const [source, name] of files) {
    checkFile(source);
    if (name.startsWith("AtlasGraph-standalone-")) checkStandalone(source, platform);
  }
  if (existsSync(output) && (!lstatSync(output).isDirectory() || readdirSync(output).length)) {
    throw new Error("Use a clean release-assets directory to avoid mixing builds");
  }
  mkdirSync(output, { recursive: true });
  for (const [source, name] of files) {
    const dest = join(output, name);
    copyFileSync(source, dest, constants.COPYFILE_EXCL);
    if (checkFile(dest) !== checkFile(source)) throw new Error("Incomplete copy: " + name);
    console.log(name);
  }
  if (!files.length || readdirSync(output).length !== files.length) throw new Error("Unexpected release asset count");
}
