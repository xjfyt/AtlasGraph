// public/favicon.png is the original transparent AtlasGraph mark.
// Run after npm ci. --write updates resources; --check never changes the tree.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const mode = process.argv[2];
if (!["--check", "--write"].includes(mode)) throw new Error("Usage: node scripts/app-icons.mjs --check | --write");

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "public/favicon.png");
const target = join(root, "src-tauri/icons");
const cli = join(root, "node_modules/@tauri-apps/cli/tauri.js");
const temp = mkdtempSync(join(tmpdir(), "atlasgraph-icons-"));

function compile(input, output) {
  // Isolate the CLI from any previously initialized Android or iOS projects.
  execFileSync(process.execPath, [cli, "icon", input, "--output", output], { cwd: temp, stdio: "pipe" });
}

// The launcher masks the adaptive foreground to different shapes. Keep all
// five circles inside the central 66 dp on the 108 dp Android canvas.
// https://developer.android.com/develop/ui/compose/system/icon_design_adaptive
function androidLayer(size, background = "") {
  const inset = (256 - size) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 256 256" width="256" height="256">
    ${background}
    <image x="${inset}" y="${inset}" width="${size}" height="${size}" xlink:href="data:image/png;base64,${readFileSync(source).toString("base64")}"/>
  </svg>`;
}

function generate() {
  const standard = join(temp, "standard");
  const mobile = join(temp, "mobile");
  compile(source, standard);
  // Adapt spacing only. Let Tauri create both legacy masks and every density.
  writeFileSync(join(temp, "legacy.svg"), androidLayer(196, '<rect width="256" height="256" fill="#fff"/>'));
  writeFileSync(join(temp, "foreground.svg"), androidLayer(132));
  writeFileSync(join(temp, "android.json"), JSON.stringify({ default: "legacy.svg", android_fg: "foreground.svg" }));
  compile("android.json", mobile);
  const adaptive = join(mobile, "android/mipmap-anydpi-v26");
  copyFileSync(join(adaptive, "ic_launcher.xml"), join(adaptive, "ic_launcher_round.xml"));
  return [standard, mobile];
}

// Tauri emits ICNS chunks in an unspecified order. Compare the actual image
// data and chunk types, avoiding a meaningless binary diff on every run.
function comparable(file) {
  const bytes = readFileSync(file);
  if (file.endsWith(".xml")) return Buffer.from(bytes.toString().replaceAll("\r\n", "\n"));
  if (!file.endsWith(".icns")) return bytes;
  if (bytes.toString("ascii", 0, 4) !== "icns" || bytes.readUInt32BE(4) !== bytes.length) return Buffer.alloc(0);
  const chunks = [];
  for (let pos = 8; pos < bytes.length;) {
    const size = bytes.readUInt32BE(pos + 4);
    if (size < 8 || size > bytes.length - pos) return Buffer.alloc(0);
    chunks.push(bytes.subarray(pos, pos + size));
    pos += size;
  }
  return Buffer.concat(chunks.sort(Buffer.compare));
}

try {
  const [standard, mobile] = generate();
  const changed = [];
  let checked = 0;
  for (const output of [standard, mobile]) {
    for (const entry of readdirSync(output, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      const name = relative(output, file);
      if (name.startsWith("android" + sep) !== (output === mobile)) continue;
      const dest = join(target, name);
      checked++;
      if (existsSync(dest) && comparable(file).equals(comparable(dest))) continue;
      changed.push(name);
      if (mode === "--write") {
        mkdirSync(dirname(dest), { recursive: true });
        copyFileSync(file, dest);
      }
    }
  }
  if (mode === "--check" && changed.length) {
    throw new Error(`Outdated app icons: ${changed.join(", ")}. Run node scripts/app-icons.mjs --write`);
  }
  console.log(`AtlasGraph icons from public/favicon.png: ${checked} checked, ${changed.length} updated.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
