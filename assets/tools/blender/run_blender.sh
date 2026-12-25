#!/usr/bin/env bash
# Runs one asset script headless.
#   BLENDER_BIN=blender (default)  -> Blender desktop app: blender -b --factory-startup -P <script>
#   BLENDER_BIN=/path/to/python    -> a Python that can `import bpy` (the bpy wheel); runs the script directly.
# Usage: assets/tools/blender/run_blender.sh <script.py>
set -euo pipefail
script="$1"
bin="${BLENDER_BIN:-blender}"
case "$bin" in
  *python*) exec "$bin" "$script" ;;
  *) exec "$bin" -b --factory-startup -P "$script" ;;
esac
