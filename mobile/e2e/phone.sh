#!/usr/bin/env bash
# Opens the app on a simulated iPhone against a stand-in server (server.ts) and goes through it with a finger:
# e2e/phone.sh <the .app> <folder for the pictures and logs> [signed-out | signed-in], a half of it or else all. The app has to
# be built with e2e/env as its .env.local.
set -uo pipefail
APP=$1 HALF=${3:-all} ID=dev.jlkendrick.vision
HERE=$(cd "$(dirname "$0")" && pwd)
OUT=$(mkdir -p "$2" && cd "$2" && pwd)
PHONE=$(xcrun simctl list devices available -j | jq -r '[.devices | to_entries[] | select(.key | test("iOS-26")) | .value[] | select(.name == "iPhone 17 Pro")] | last | .udid')
echo "Phone: $PHONE"
xcrun simctl boot "$PHONE"
xcrun simctl bootstatus "$PHONE" -b | tail -1
xcrun simctl ui "$PHONE" appearance dark
xcrun simctl status_bar "$PHONE" override --time "9:41" --batteryState charged --batteryLevel 100 --cellularBars 4 --wifiBars 3
plutil -replace EXUpdatesURL -string http://localhost:4123/expo "$APP/Expo.plist"
# install <YES | NO>: the app, as one that takes newer versions or not
install() {
  plutil -replace EXUpdatesEnabled -bool "$1" "$APP/Expo.plist"
  xcrun simctl uninstall "$PHONE" "$ID"
  xcrun simctl install "$PHONE" "$APP"
}
install NO || exit 1
bun "$HERE/server.ts" "$OUT" "$OUT/version" &
SERVER=$!
# What the app itself says, touches included: Maestro's own log of the phone starts too late to show the first one
xcrun simctl spawn "$PHONE" log stream --style compact --predicate 'process == "CourtVision" AND NOT sender == "XCTAutomationSupport"' >"$OUT/app.log" 2>&1 &
LOG=$!
trap 'kill $SERVER $LOG' EXIT

# A phone that has just started takes half a minute over its first app: not a time to touch it
xcrun simctl launch "$PHONE" "$ID" >/dev/null
sleep 25
xcrun simctl io "$PHONE" screenshot "$OUT/0-first-start.png" 2>/dev/null

export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true MAESTRO_DRIVER_STARTUP_TIMEOUT=240000
FAILED=0
# try <flow>: once through it, and when it failed what the screen held
try() {
  (cd "$OUT" && maestro test --test-output-dir "$OUT/maestro-$1" "$HERE/$1.yaml") 2>&1 | grep -v "^$" | tail -60 | tee "$OUT/maestro-$1.txt"
  grep -q "COMPLETED" "$OUT/maestro-$1.txt" && ! grep -q "FAILED" "$OUT/maestro-$1.txt" && return 0
  xcrun simctl io "$PHONE" screenshot "$OUT/$1-stopped-here.png" 2>/dev/null
  maestro hierarchy >"$OUT/$1-hierarchy.txt" 2>&1
  return 1
}
# go <flow>: twice at most. GitHub's Macs are slow enough to lose a touch now and then, Safari's own page included
go() {
  try "$1" && return
  echo "::warning::$1 stopped, and is tried once more"
  for F in "maestro-$1.txt" "$1-stopped-here.png" "$1-hierarchy.txt"; do mv "$OUT/$F" "$OUT/first-$F"; done
  curl -s localhost:4123/end-the-key
  try "$1" || FAILED=1
}
if [ "$HALF" != signed-in ]; then
  go signed-out
  # This checkout's own JavaScript is the newer version that the app takes
  (set -a && . "$HERE/env" && "$HERE/../scripts/make-version.sh" "$OUT/made" && node "$HERE/../scripts/clean-version.mjs" "$OUT/made" "$OUT/version" 0123456) >"$OUT/version.log" 2>&1 || { tail "$OUT/version.log"; FAILED=1; }
  install YES
  go versions
  install NO
  rm -rf "$OUT/made" "$OUT/version"
fi
[ "$HALF" = signed-out ] && exit $FAILED
go signed-in
curl -s localhost:4123/end-the-key
go key-ended
# What the server was asked: a sign-in that went the whole way, and a stream that opened
for LINE in "200 POST /v1/app/key" "200 GET /v1/internal/teams/overview" "200 POST /v1/internal/teams/.*/desk/market" "200 GET /v1/internal/teams/.*/player-lines" "200 POST /v1/internal/teams/.*/league/moves/test" "200 POST /v1/internal/teams/.*/lineups" "200 POST /v1/internal/ai/conversations/.*/turns" "200 POST /v1/internal/teams/.*/pickups" "200 PUT /v1/internal/ai/asks/1/approval" "200 POST /v1/internal/drafts/1/dime/seat" "200 POST /v1/internal/drafts/2/picks" "200 POST /v1/internal/drafts/2/mock/advance" "stream opened" "401 GET /v1/internal/teams/overview"; do
  grep -q "$LINE" "$OUT/server.log" || { echo "The server never saw: $LINE"; FAILED=1; }
done
# A stream that the server ended is asked for again after its two seconds, not after the half minute of a refused one
grep -Eq "stream back after [0-9]{4} ms" "$OUT/server.log" || { echo "A stream that ended did not come back at once"; FAILED=1; }
# The screen read the matchup again after each of three pushes in a row: its own look, every half minute, never does
awk '/score pushed/ { run = read ? run + 1 : 0; read = 0; if (run > best) best = run } /GET .*\/matchups\/live\// { read = 1 } END { exit best < 3 }' "$OUT/server.log" || { echo "A pushed score did not reach the screen"; FAILED=1; }
# A league that changed is read again at once, not at the next look of its own
grep -A6 "league changed" "$OUT/server.log" | grep -q "200 GET /v1/internal/teams/overview" || { echo "A league that changed was not read again"; FAILED=1; }
exit $FAILED
