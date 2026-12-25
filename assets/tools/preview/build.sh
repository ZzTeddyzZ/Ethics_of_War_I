#!/usr/bin/env bash
# Bundles the preview harness into assets/tools/_out/preview/ (git-ignored).
set -euo pipefail
cd "$(dirname "$0")/../../.."
OUT=assets/tools/_out/preview
mkdir -p "$OUT"
npx esbuild assets/tools/preview/preview.js --bundle --format=iife --outfile="$OUT/preview.js" --log-level=warning
cp assets/tools/preview/index.html "$OUT/index.html"
echo "built $OUT"
