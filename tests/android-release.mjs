// node tests/android-release.mjs <signed-or-unsigned.apk>
// APK contents and alignment are independent of the release signing key.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const { ANDROID_HOME, JAVA_HOME } = process.env;
assert(ANDROID_HOME && JAVA_HOME, "请设置 ANDROID_HOME 和 JAVA_HOME");
assert.equal(process.argv.length, 3, "用法：node tests/android-release.mjs <APK>");
const apk = resolve(process.argv[2]);
const config = JSON.parse(readFileSync(new URL("../src-tauri/tauri.android.conf.json", import.meta.url)));
const { version } = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url)));
const versions = readdirSync(join(ANDROID_HOME, "build-tools"))
  .filter(v => /^\d+\.\d+\.\d+$/.test(v) && parseInt(v, 10) >= 35)
  .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
assert(versions.length, "需要 Android SDK Build-Tools 35 或更高版本");
const tools = join(ANDROID_HOME, "build-tools", versions[0]);
const exe = process.platform === "win32" ? ".exe" : "";
const run = (command, args, cwd) => execFileSync(command + exe, args, { cwd, encoding: "utf8" });
const info = run(join(tools, "aapt"), ["dump", "badging", apk]);
assert(info.includes(`package: name='${config.identifier}'`), "应用标识不匹配");
assert(info.includes(`versionName='${version}'`), "安装包版本与仓库不一致");
const [major, minor, patch] = version.split(".").map(Number);
const code = major * 1_000_000 + minor * 1_000 + patch;
assert(info.includes(`versionCode='${code}'`), "版本编号须与项目版本匹配，以便覆盖升级");
assert(info.includes("sdkVersion:'24'"), "Android 最低版本应为 API 24");
assert(info.includes("compileSdkVersion='37'"), "Android 应使用 API 37 编译");
assert(info.includes("targetSdkVersion:'36'"), "在实现局域网运行时授权前应保持 targetSdk 36");
assert(info.includes("uses-permission: name='android.permission.INTERNET'"), "缺少数据库连接所需的网络权限");
assert(!info.includes("android.permission.ACCESS_LOCAL_NETWORK"), "targetSdk 36 无需声明额外的局域网授权");
assert(!info.includes("application-debuggable"), "不能发布调试包");
assert(info.includes(`launchable-activity: name='${config.identifier}.MainActivity'`), "未找到启动 Activity");
const abi = /^native-code: '(arm64-v8a|x86_64)'\s*$/m.exec(info)?.[1];
assert(abi, "每个发布包应仅包含一个 64 位目标架构");
run(join(tools, "zipalign"), ["-c", "-P", "16", "4", apk]);

// zipalign verifies file placement in the ZIP. The OS also requires each
// ELF PT_LOAD segment to have compatible alignment and offset independently.
function checkLibrary(bytes) {
  assert.equal(bytes.subarray(0, 6).toString("hex"), "7f454c460201", "需要小端 ELF64 文件");
  assert.equal(bytes.readUInt16LE(18), abi === "arm64-v8a" ? 183 : 62, "ELF 架构不匹配");
  const start = Number(bytes.readBigUInt64LE(32));
  const size = bytes.readUInt16LE(54);
  const count = bytes.readUInt16LE(56);
  let loads = 0;
  for (let i = 0; i < count; i++) {
    const ph = start + i * size;
    if (bytes.readUInt32LE(ph) !== 1) continue; // PT_LOAD
    const offset = bytes.readBigUInt64LE(ph + 8);
    const address = bytes.readBigUInt64LE(ph + 16);
    const alignment = bytes.readBigUInt64LE(ph + 48);
    assert(alignment >= 16384n && (alignment & (alignment - 1n)) === 0n, "ELF 段对齐小于 16 KiB 或无效");
    assert.equal(offset % alignment, address % alignment, "ELF 文件与内存偏移不一致");
    loads++;
  }
  assert(loads > 0, "未找到可载入的 ELF 段");
  const sections = Number(bytes.readBigUInt64LE(40));
  const sectionSize = bytes.readUInt16LE(58);
  for (let i = 0; i < bytes.readUInt16LE(60); i++) {
    assert.notEqual(bytes.readUInt32LE(sections + i * sectionSize + 4), 2, "发布库仍含 SHT_SYMTAB 调试符号表");
  }
}

const dir = mkdtempSync(join(tmpdir(), "atlasgraph-apk-"));
try {
  const jar = join(JAVA_HOME, "bin", "jar");
  const libs = run(jar, ["tf", apk]).split(/\r?\n/).filter(name => name.endsWith(".so"));
  assert(libs.includes(`lib/${abi}/libtauri_app_lib.so`), "未找到 AtlasGraph 原生库");
  for (const name of libs) {
    assert(name.startsWith(`lib/${abi}/`) && /^lib\/[^/]+\/lib[\w.-]+\.so$/.test(name), "意外的原生库路径");
    run(jar, ["xf", apk, name], dir);
    checkLibrary(readFileSync(join(dir, name)));
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`AtlasGraph ${version} · ${abi} · ${(statSync(apk).size / 1048576).toFixed(2)} MiB · release · ZIP / ELF 16 KiB OK`);
