#!/usr/bin/env bash
# Package only tracked inputs, with a README whose links work after extraction.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(git show HEAD:package.json | node -p 'JSON.parse(require("fs").readFileSync(0,"utf8")).version')
file="AtlasGraph-web_${version}.zip"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
git show HEAD:docs/07-user-guide/02-web.md | sed \
  -e 's@](\.\./\.\./@](@g' \
  -e 's@](images/@](docs/07-user-guide/images/@g' \
  -e "s@](01-manual.md)@](https://github.com/xjfyt/AtlasGraph/blob/v$version/docs/07-user-guide/01-manual.md)@g" \
  -e "s@](03-verification.md)@](https://github.com/xjfyt/AtlasGraph/blob/v$version/docs/07-user-guide/03-verification.md)@g" \
  -e "s@](\.\./README.md)@](https://github.com/xjfyt/AtlasGraph/blob/v$version/docs/README.md)@g" \
  > "$temp/README.md"
git archive --format=zip --prefix="AtlasGraph-$version/" --add-file="$temp/README.md" -o "$file" HEAD -- \
  Dockerfile .dockerignore compose.yaml compose.demo.yaml .env.example examples LICENSE \
  package.json package-lock.json 'tsconfig*.json' vite.config.ts index.html public src web \
  docs/07-user-guide/images/overview.png docs/07-user-guide/images/login.png
unzip -tq "$file"
unzip -q "$file" -d "$temp/web"
cd "$temp/web/AtlasGraph-$version"
[[ -s README.md && -s .env.example && ! -e .env ]]
DEMO_PASSWORD=check-compose-only docker compose -f compose.demo.yaml config -q
