#!/usr/bin/env bash
# Runs both HTTP suites against a feed app binary, each on its own fresh copy of the seed.
#   CHALLENGE=/path/to/twelve-dollar-server-challenge test/run.sh bin/feed
# CHALLENGE is a clone of github.com/arjaythedev/twelve-dollar-server-challenge with its seed built.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
app="${1:-$here/../bin/feed}"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/redline-test.XXXXXX")"
pids=()
trap 'kill "${pids[@]}" 2>/dev/null; rm -rf "$tmp"' EXIT

start() { # start <port> <name>: a server on its own copy of the seed
  cp -c "$CHALLENGE/seed/feed.db" "$tmp/$2.db" 2>/dev/null || cp "$CHALLENGE/seed/feed.db" "$tmp/$2.db"
  SQLITE_PATH="$tmp/$2.db" JWT_SECRET=twelve-dollar-challenge PORT=$1 "$app" > "$tmp/$2.log" 2>&1 &
  pids+=($!)
  for _ in $(seq 100); do curl -sf "http://127.0.0.1:$1/health" > /dev/null && return; sleep 0.1; done
  echo "$2: the app did not start"; cat "$tmp/$2.log"; exit 1
}
start 3911 api; start 3912 pages

bash "$CHALLENGE/test/test.sh" http://127.0.0.1:3911 > "$tmp/api.out" 2>&1 & api=$!
BASE_URL=http://127.0.0.1:3912 node --test "$here/app.test.mjs" > "$tmp/pages.out" 2>&1 & pages=$!
wait $api; a=$?
wait $pages; p=$?
grep -A2 FAIL "$tmp/api.out"; tail -1 "$tmp/api.out"
[ $p = 0 ] || cat "$tmp/pages.out"
grep -E '^(ℹ|#) (tests|pass|fail) ' "$tmp/pages.out" | tr '\n' ' '; echo
[ $a = 0 ] && [ $p = 0 ]
