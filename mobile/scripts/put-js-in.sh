#!/usr/bin/env bash
# Puts this checkout's JavaScript, with its pictures and fonts, into an app that was compiled before, as Xcode would have:
# scripts/put-js-in.sh <the .app>. Runs on Linux too. An app for a real phone has to be signed again afterwards.
set -euo pipefail
APP=$(cd "$1" && pwd)
NEW=$(mktemp -d)
trap 'rm -rf "$NEW"' EXIT
cd "$(dirname "$0")/.."
[ -f "$APP/main.jsbundle" ] || { echo "No JavaScript in $APP"; exit 1; }
HERMES=$(node -p 'const at = (x, from) => require("path").dirname(require.resolve(x + "/package.json", { paths: [from] })); at("hermes-compiler", at("react-native", "."))')
case $(uname) in Darwin) ON=osx-bin ;; *) ON=linux64-bin ;; esac
# The two steps of react-native's scripts/react-native-xcode.sh, with what it gives them for a release
NODE_ENV=production npx expo export:embed --entry-file index.ts --platform ios --dev false --minify false --reset-cache --bundle-output "$NEW/main.js" --assets-dest "$NEW/app"
"$HERMES/hermesc/$ON/hermesc" -emit-binary -O -w -out "$NEW/app/main.jsbundle" "$NEW/main.js"
rm -rf "$APP/assets" "$APP/main.jsbundle"
cp -R "$NEW/app/." "$APP/"
