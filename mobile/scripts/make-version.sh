#!/usr/bin/env bash
# This checkout's JavaScript, with its pictures and fonts, as a version that the app on a phone can open:
# scripts/make-version.sh <a new folder>. It is sent by clean-version.mjs and eas-cli (.github/workflows/app-version-send.yml).
set -euo pipefail
mkdir -p "$1"
OUT=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
npx expo export --platform ios --output-dir "$OUT/dist"
npx expo config --type public --json > "$OUT/config.json"
# Which apps can take it
scripts/compiled-hash.sh > "$OUT/fits"
