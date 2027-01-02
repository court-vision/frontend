#!/usr/bin/env bash
# One hash of all in the app that is compiled: its libraries, app.json, the icon. Two checkouts with the same one differ only in
# JavaScript, so what was compiled for the one does for the other (put-js-in.sh). It is the same on Linux and on a Mac.
set -euo pipefail
cd "$(dirname "$0")/.."
FINGERPRINT=$(node -p 'const at = (x, from) => require("path").dirname(require.resolve(x + "/package.json", { paths: [from] })); at("@expo/fingerprint", at("expo", "."))')
node "$FINGERPRINT/bin/cli.js" fingerprint:generate --platform ios . | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).hash'
