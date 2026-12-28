#!/usr/bin/env bash
# Makes a new app with two models from the last commit of this clone, tests it, builds it and uses it over HTTP.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/tracks-new.XXXXXX")"
app=""
trap 'kill $app 2>/dev/null || true; rm -rf "$tmp"' EXIT
export TRACKS_URL="file://$root" TRACKS_REV="$(git -C "$root" rev-parse HEAD)"
cd "$tmp"
"$root/bin/tracks" new blog > "$tmp/out" 2>&1
cd blog
"$root/bin/tracks" scaffold blog_post title body >> "$tmp/out" 2>&1
"$root/bin/tracks" scaffold book name >> "$tmp/out" 2>&1
blood pkg lock > /dev/null
blood test .
blood build blog.main -o bin/blog
bin/blog migrate
PORT=3931 bin/blog 2> "$tmp/log" & app=$!
for _ in $(seq 50); do curl -s -o /dev/null http://127.0.0.1:3931/ && break; sleep 0.1; done
expect() { [ "$1" = "$2" ] || { echo "FAIL: wanted $2, got $1 ($3)"; exit 1; }; }
expect "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -d 'blog_post[title]=Hi&blog_post[body]=<b>there' http://127.0.0.1:3931/blog_posts)" "303 http://127.0.0.1:3931/blog_posts/1" create
expect "$(curl -s http://127.0.0.1:3931/blog_posts/1 | grep -c '&lt;b&gt;there')" 1 escaping
expect "$(curl -s -o /dev/null -w '%{http_code}' -d 'blog_post[title]=' http://127.0.0.1:3931/blog_posts/1)" 422 validation
expect "$(curl -s -o /dev/null -w '%{http_code}' -H 'Sec-Fetch-Site: cross-site' -X POST http://127.0.0.1:3931/blog_posts/1/delete)" 403 'cross-site post'
expect "$(curl -s -o /dev/null -w '%{http_code}' -X POST http://127.0.0.1:3931/blog_posts/1/delete)" 303 delete
expect "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3931/blog_posts/1)" 404 'after delete'
echo "generator: ok"
