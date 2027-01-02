#!/usr/bin/env bash
# This checkout's JavaScript, with its pictures and fonts, as a version that the app on a phone can open: scripts/make-version.sh
# <a new folder>. Beside it go the two files that eas-cli reads, so that it is sent (app-version-send.yml) with nothing of this
# repo checked out or installed. In them the app.json is as the app reads it, with its rule for what fits which app worked out.
set -euo pipefail
mkdir -p "$1"
OUT=$(cd "$1" && pwd)
cd "$(dirname "$0")/.."
npx expo export --platform ios --output-dir "$OUT/dist"
npx expo config --type public --json > "$OUT/config.json"
FITS=$(scripts/compiled-hash.sh) COMMIT=${COMMIT:-$(git rev-parse HEAD)} OUT=$OUT node -e '
const fs = require("fs");
const { FITS, COMMIT, OUT } = process.env;
const { plugins, ...app } = JSON.parse(fs.readFileSync(`${OUT}/config.json`, "utf8"));
const expo = { ...app, runtimeVersion: FITS, extra: { ...app.extra, commit: COMMIT } };
fs.writeFileSync(`${OUT}/app.json`, JSON.stringify({ expo }, null, 2));
fs.writeFileSync(`${OUT}/package.json`, JSON.stringify({ name: "app-version", private: true, dependencies: { "expo-updates": "*" } }));
'
rm "$OUT/config.json"
