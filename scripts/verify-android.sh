#!/usr/bin/env bash
# Verify the public identity as well as the code signature before distribution.
set -euo pipefail
cd "$(dirname "$0")/.."
file=${1:?Expected a signed AtlasGraph APK}
tools="$ANDROID_HOME/build-tools/37.0.0"
version=$(node -p 'require("./package.json").version')
node tests/android-release.mjs "$file"
abi=$("$tools/aapt" dump badging "$file" | awk -F"'" '/^native-code:/ {print $2}')
[[ "$(basename "$file")" = "AtlasGraph-neo4j_${version}_${abi}.apk" ]] || { echo "Unexpected filename for $abi" >&2; exit 1; }
certs=$("$tools/apksigner" verify --verbose --print-certs "$file")
# Build Tools 37 labels certificates with the signature scheme (e.g. V3.0 Signer:).
# Reject multiple signers and compare the certificate, never the public key.
digest=$(printf '%s\n' "$certs" | awk '
  /^Number of signers: / { signers = $NF }
  /^(Signer #[0-9]+|V[0-9]+[.][0-9]+ Signer:) certificate SHA-256 digest: / { print tolower($NF) }
  END { if (signers != 1) exit 1 }
')
[[ "$digest" = "4c3ee539d754f73384bf3206c1900c78d0989243c3a4159bf0e52470f3fc84cc" ]] || { echo 'Unexpected signing certificate' >&2; exit 1; }
echo "Verified $abi · SHA-256 certificate $digest"
