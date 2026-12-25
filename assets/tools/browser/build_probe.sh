#!/usr/bin/env bash
# Bundles the GLB browser probe into assets/tools/_out/browser/ (not committed).
set -euo pipefail
cd "$(dirname "$0")/../../.."
OUT=assets/tools/_out/browser
mkdir -p "$OUT"
npx esbuild assets/tools/browser/glb_probe.js --bundle --format=iife --outfile="$OUT/glb_probe.js" --log-level=warning
cat > "$OUT/index.html" <<'HTML'
<!doctype html><html><head><meta charset="utf-8"><title>GLB probe</title>
<style>html,body{margin:0;background:#202428}canvas{width:640px;height:480px;display:block}</style>
</head><body><canvas id="c" width="640" height="480"></canvas>
<script src="glb_probe.js"></script></body></html>
HTML
cp assets/tools/_out/probe.glb "$OUT/probe.glb"
echo "built $OUT"
