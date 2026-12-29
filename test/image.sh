#!/usr/bin/env bash
# Runs both HTTP suites against a feed app's Docker image, each on its own fresh copy of the seed.
#   CHALLENGE=/path/to/twelve-dollar-server-challenge test/image.sh bench-vein
# Needs the volume bench-seed, which `node bench/bench.mjs setup` makes.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
image="$1"; name="bench-test-$image"; tmp="$(mktemp -d)"
trap 'docker rm -f "$name-api" "$name-pages" > /dev/null 2>&1; docker volume rm "$name-api" "$name-pages" > /dev/null 2>&1; rm -rf "$tmp"' EXIT

start() { # start <name>: prints the port
  docker run --rm -v bench-seed:/seed:ro -v "$name-$1:/data" alpine sh -c 'cp /seed/feed.db /data/feed.db && chmod -R 777 /data'
  docker run -d --name "$name-$1" -p 127.0.0.1::3000 -v "$name-$1:/data" -e SQLITE_PATH=/data/feed.db \
    -e JWT_SECRET=twelve-dollar-challenge -e HOST=0.0.0.0 -e PORT=3000 "$image" > /dev/null
  local port; port=$(docker port "$name-$1" 3000 | head -1 | sed 's/.*://')
  for _ in $(seq 100); do curl -sf "http://127.0.0.1:$port/health" > /dev/null && { echo "$port"; return; }; sleep 0.2; done
  echo "$image did not start" >&2; docker logs "$name-$1" >&2; return 1
}
api=$(start api) && pages=$(start pages) || exit 1

bash "$CHALLENGE/test/test.sh" "http://127.0.0.1:$api" > "$tmp/api" 2>&1 & a=$!
BASE_URL="http://127.0.0.1:$pages" node --test "$here/app.test.mjs" > "$tmp/pages" 2>&1 & p=$!
wait $a; a=$?; wait $p; p=$?
echo "== $image"
grep -A2 FAIL "$tmp/api"; tail -1 "$tmp/api"
[ $p = 0 ] || cat "$tmp/pages"
grep -E '^(ℹ|#) (tests|pass|fail) ' "$tmp/pages" | tr '\n' ' '; echo
[ $a = 0 ] && [ $p = 0 ]
