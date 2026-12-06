#!/bin/sh
# Smoke test for the Docker image: runtime config, built-in Immich proxy and SPA serving.
# Usage: docker/smoke-test.sh <image>
set -eu

IMAGE=${1:?usage: $0 <image>}
NAME=immich-rate-smoke-$$
STUB_DIR=$(mktemp -d)
CONTAINERS="immich"

cleanup() {
  for c in $CONTAINERS; do
    docker rm -f "$NAME-$c" >/dev/null 2>&1 || true
  done
  docker network rm "$NAME" >/dev/null 2>&1 || true
  rm -rf "$STUB_DIR"
}
trap cleanup EXIT
trap 'exit 130' INT TERM HUP

fail() {
  echo "FAIL: $*"
  for c in $CONTAINERS; do
    echo "--- logs of $NAME-$c"
    docker logs "$NAME-$c" 2>&1 | tail -10 || true
  done
  exit 1
}

# start <suffix> [docker run args...]: start the image on the test network
start() {
  suffix=$1
  shift
  CONTAINERS="$CONTAINERS $suffix"
  docker run -d --name "$NAME-$suffix" --network "$NAME" "$@" "$IMAGE" >/dev/null
}

# GET a path from inside a container (works without published ports / on Docker Desktop)
get() {
  docker exec "$NAME-$1" wget -qO- --header "x-api-key: smoke-key" "http://127.0.0.1$2"
}

# get_as <suffix> <path> <header>...: GET with extra request headers
get_as() {
  c=$1
  path=$2
  shift 2
  set -- --header "x-api-key: smoke-key" "$@"
  docker exec "$NAME-$c" wget -qO- "$@" "http://127.0.0.1$path"
}

wait_ready() {
  i=0
  until get "$1" /config.js >/dev/null 2>&1; do
    i=$((i + 1))
    [ "$i" -lt 30 ] || fail "$1 did not become ready"
    sleep 1
  done
}

expect_proxied() {
  get "$1" /config.js | grep -q 'proxy: true' || fail "$1: config.js does not enable the proxy"
  response=$(get "$1" '/api/server/ping?x=1') || fail "$1: proxy request failed"
  echo "$response" | grep -q '"uri":"/api/server/ping?x=1"' || fail "$1: unexpected upstream path: $response"
  echo "$response" | grep -q '"key":"smoke-key"' || fail "$1: x-api-key not forwarded: $response"
}

expect_direct() {
  get "$1" /config.js | grep -q 'proxy: false' || fail "$1: config.js should disable the proxy"
  if get "$1" /api/server/ping >/dev/null 2>&1; then
    fail "$1: /api/ must not be served without the proxy"
  fi
}

# Stub Immich: echoes path and API key as JSON
cat > "$STUB_DIR/default.conf" <<'EOF'
server {
  listen 2283;
  location /api/ {
    default_type application/json;
    return 200 '{"uri":"$request_uri","key":"$http_x_api_key"}';
  }
}
EOF
chmod 644 "$STUB_DIR/default.conf"
printf '# people signed in at the reverse proxy\nAlice@Example.com server-key-1\r\n\n' > "$STUB_DIR/user-keys"
printf 'alice@example.com\n' > "$STUB_DIR/bad-keys"
chmod 644 "$STUB_DIR/user-keys" "$STUB_DIR/bad-keys"

docker network create "$NAME" >/dev/null
docker run -d --name "$NAME-immich" --network "$NAME" --network-alias immich-server \
  -v "$STUB_DIR/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:alpine >/dev/null

start proxied -e IMMICH_URL=http://immich-server:2283/
start public -e IMMICH_URL=http://immich-server:2283 -e IMMICH_PUBLIC_URL=https://photos.example.com/
start direct
start keys -e IMMICH_URL=http://immich-server:2283 -e IMMICH_RATE_USER_KEYS=/keys \
  -v "$STUB_DIR/user-keys:/keys:ro"
for c in proxied public direct keys; do
  wait_ready "$c"
done

echo "== proxy target from IMMICH_URL"
expect_proxied proxied
get proxied /config.js | grep -q 'serverUrl: ""' || fail "config.js should announce no Immich URL"
get proxied /some/deep/link | grep -q '<div id="app">' || fail "SPA fallback broken"
echo "ok"

echo "== IMMICH_PUBLIC_URL is announced in config.js"
expect_proxied public
get public /config.js | grep -q 'serverUrl: "https://photos.example.com"' || fail "config.js misses IMMICH_PUBLIC_URL: $(get public /config.js)"
echo "ok"

echo "== no IMMICH_URL: direct mode"
expect_direct direct
get direct / | grep -q 'config.js' || fail "index.html does not load config.js"
docker exec "$NAME-direct" wget -qS -O /dev/null http://127.0.0.1/manifest.webmanifest 2>&1 \
  | grep -qi 'content-type: application/manifest+json' || fail "manifest served with the wrong content type"
echo "ok"

echo "== IMMICH_RATE_USER_KEYS: the proxy adds the key of the signed-in person"
get proxied /config.js | grep -q 'serverKey: false' || fail "config.js should announce no server key: $(get proxied /config.js)"
get_as keys /config.js --header "X-authentik-email: alice@example.com" | grep -q 'serverKey: true' \
  || fail "config.js should announce the server key for a known email"
get_as keys /api/users/me --header "X-authentik-email: alice@example.com" | grep -q '"key":"server-key-1"' \
  || fail "the server key was not added for a known email"
get keys /config.js | grep -q 'serverKey: false' || fail "config.js announces a server key without a sign-in"
get keys /api/users/me | grep -q '"key":"smoke-key"' || fail "the browser key was not forwarded without a sign-in"
get_as keys /api/users/me --header "X-authentik-email: bob@example.com" | grep -q '"key":"smoke-key"' \
  || fail "the browser key was not forwarded for an unknown email"
get_as keys /api/users/me --header "X-authentik-email: alice@example.com" --header "X-Auth-Fallback: true" \
  | grep -q '"key":"smoke-key"' || fail "the server key was added for a break-glass sign-in"
echo "ok"

echo "== invalid IMMICH_RATE_USER_KEYS stops the container"
if output=$(docker run --rm -e IMMICH_URL=http://immich-server:2283 -e IMMICH_RATE_USER_KEYS=/keys \
  -v "$STUB_DIR/bad-keys:/keys:ro" "$IMAGE" 2>&1); then
  fail "container started with an invalid IMMICH_RATE_USER_KEYS file"
fi
echo "$output" | grep -q 'error: IMMICH_RATE_USER_KEYS line 1' || fail "missing error message: $output"
echo "ok"

echo "== invalid IMMICH_URL stops the container"
if output=$(docker run --rm -e IMMICH_URL=immich-server:2283 "$IMAGE" 2>&1); then
  fail "container started with an invalid IMMICH_URL"
fi
echo "$output" | grep -q 'error: IMMICH_URL' || fail "missing error message: $output"
echo "ok"

echo "== invalid IMMICH_PUBLIC_URL stops the container"
if output=$(docker run --rm -e IMMICH_URL=http://immich-server:2283 -e 'IMMICH_PUBLIC_URL=https://x.example.com/"};alert(1)//' "$IMAGE" 2>&1); then
  fail "container started with an invalid IMMICH_PUBLIC_URL"
fi
echo "$output" | grep -q 'error: IMMICH_PUBLIC_URL' || fail "missing error message: $output"
echo "ok"

echo "Smoke test passed"
