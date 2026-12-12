#!/usr/bin/env bash
# Run locally. The Android keystore and password file stay outside the source tree.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root"
output=${1:?Pass an absolute output directory}
[[ "$output" = /* ]] || { echo 'Expected an absolute output directory' >&2; exit 1; }
: "${ANDROID_KEYSTORE:?Set ANDROID_KEYSTORE to a local release keystore}"
: "${ANDROID_PASSWORD_FILE:?Set ANDROID_PASSWORD_FILE to a private password file}"
apk_root=${2:-src-tauri/gen/android/app/build/outputs/apk}
version=$(node -p 'require("./package.json").version')
mkdir -p "$output"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
for variant in arm64 x86_64; do
  abi=$variant
  if [[ "$variant" = arm64 ]]; then abi=arm64-v8a; fi
  files=("$apk_root/$variant"/release/*.apk)
  [[ ${#files[@]} = 1 && -f "${files[0]}" ]] || { echo "Expected one $abi release APK" >&2; exit 1; }
  file="AtlasGraph-neo4j_${version}_$abi.apk"
  [[ ! -e "$output/$file" ]] || { echo "Already exists: $file" >&2; exit 1; }
  node tests/android-release.mjs "${files[0]}"
  "$ANDROID_HOME/build-tools/37.0.0/apksigner" sign --ks "$ANDROID_KEYSTORE" \
    --ks-key-alias atlasgraph --ks-pass "file:$ANDROID_PASSWORD_FILE" \
    --v4-signing-enabled false --out "$temp/$file" "${files[0]}"
  bash scripts/verify-android.sh "$temp/$file"
done
mv "$temp"/*.apk "$output/"
