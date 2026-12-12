// gh release view "$TAG" --json assets,isDraft,tagName > assets.json
// node scripts/check-release.mjs "$TAG" assets.json
import { readFileSync, writeFileSync } from "node:fs";
import { desktopNames, version } from "./collect-bundles.mjs";

const [tag, input, ...extra] = process.argv.slice(2);
if (!input || extra.length) throw new Error("Expected <release tag> <assets.json>");
const release = JSON.parse(readFileSync(input, "utf8"));
if (tag !== "v" + version || release.tagName !== tag) throw new Error("Package version, tag and draft tag must match");
if (release.isDraft !== true) throw new Error("Only a draft release can be verified");
if (!Array.isArray(release.assets)) throw new Error("Missing release assets");

const expected = new Set([
  ...desktopNames(),
  `AtlasGraph-web_${version}.zip`,
  `AtlasGraph-neo4j_${version}_arm64-v8a.apk`,
  `AtlasGraph-neo4j_${version}_x86_64.apk`,
]);
if (expected.size !== 56) throw new Error("Expected 56 distinct asset names in the release matrix");

const checksums = new Map();
for (const { name, state, digest, size } of release.assets) {
  if (!expected.has(name) && name !== "SHA256SUMS") throw new Error("Unexpected asset: " + name);
  if (checksums.has(name)) throw new Error("Duplicate asset: " + name);
  if (state !== "uploaded" || !Number.isSafeInteger(size) || size < 1) throw new Error("Incomplete upload: " + name);
  if (typeof digest !== "string" || !/^sha256:[a-f0-9]{64}$/i.test(digest)) throw new Error("Missing or invalid SHA-256: " + name);
  checksums.set(name, digest.slice(7).toLowerCase());
}
const missing = [...expected].filter(name => !checksums.has(name));
if (missing.length) throw new Error("Missing assets: " + missing.join(", "));

// Use only GitHub's uploaded asset digests. A previous checksum file cannot
// include itself and is replaced by the caller on a draft retry.
const lines = [...expected].sort().map(name => checksums.get(name) + "  " + name);
writeFileSync("SHA256SUMS", lines.join("\n") + "\n");
console.log(`Verified ${expected.size} assets for ${tag}. Wrote SHA256SUMS.`);
