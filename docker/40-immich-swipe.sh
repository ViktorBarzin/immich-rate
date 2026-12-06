#!/bin/sh
# Runs before nginx starts (official nginx image, /docker-entrypoint.d/) and writes the runtime
# part of the nginx config, included by default.conf.
#
# Built-in Immich proxy: /api/ on this container is forwarded to IMMICH_URL (e.g.
# http://immich-server:2283), so browser and API share one origin and Immich needs no CORS
# headers. Without IMMICH_URL the proxy is off and the browser calls Immich directly (Immich, or
# the reverse proxy in front of it, must then send CORS headers).
#
# IMMICH_PUBLIC_URL (optional): the Immich URL as people open it in the browser. /config.js
# announces it, so the sign-in form only asks for an API key and "Open in Immich" links to it.
set -eu

ME=$(basename "$0")
OUT_DIR="${IMMICH_SWIPE_NGINX_DIR:-/etc/nginx/immich-swipe}"
OUT_FILE="$OUT_DIR/runtime.conf"

log() {
  echo "$ME: $*"
}

disable_proxy() {
  cat > "$OUT_FILE" <<'EOF'
location ^~ /api/ {
    default_type application/json;
    return 404 '{"message":"The built-in Immich proxy of Immich Rate is disabled. Set IMMICH_URL on the container, or use the URL of your Immich server as server URL."}';
}
EOF
  log "built-in Immich proxy disabled: $*"
  exit 0
}

# Accept http(s)://host[:port], tolerate surrounding whitespace, a trailing slash or /api
normalize() {
  value=$(printf '%s' "$1" | tr -d '[:space:]')
  value=${value%/}
  value=${value%/api}
  printf '%s' "${value%/}"
}

if ! mkdir -p "$OUT_DIR" 2>/dev/null || [ ! -w "$OUT_DIR" ]; then
  log "warning: $OUT_DIR is not writable, skipping the built-in Immich proxy"
  exit 0
fi

URL_PATTERN='^https?://([A-Za-z0-9._-]+|\[[0-9A-Fa-f:.]+\])(:[0-9]{1,5})?$'

# Public Immich URL for /config.js. Checked against the same pattern, so it is safe to put into
# the JavaScript string nginx returns.
public_url=$(normalize "${IMMICH_PUBLIC_URL:-}")
if [ -n "$public_url" ] && ! printf '%s' "$public_url" | grep -Eq "$URL_PATTERN"; then
  log "error: IMMICH_PUBLIC_URL must be scheme, host and optional port, e.g. https://immich.example.com (got '$IMMICH_PUBLIC_URL')"
  exit 1
fi
printf 'set $immich_public_url "%s";\n' "$public_url" > "$OUT_DIR/public-url.conf"
[ -n "$public_url" ] && log "Immich link: $public_url (from IMMICH_PUBLIC_URL)"

raw=${IMMICH_URL:-}
url=$(normalize "$raw")

if [ -z "$url" ]; then
  disable_proxy "IMMICH_URL is not set, the browser connects to Immich directly (requires CORS headers on Immich)"
fi

if ! printf '%s' "$url" | grep -Eq "$URL_PATTERN"; then
  log "error: IMMICH_URL must be scheme, host and optional port, e.g. http://immich-server:2283 (got '$raw')"
  exit 1
fi

# Resolve the Immich host per request instead of once at startup, so nginx starts even if
# Immich is not up yet (and picks up new container IPs).
resolvers=$(awk 'BEGIN { ORS = " " } $1 == "nameserver" { if ($2 ~ /%/) next; if ($2 ~ /:/) print "[" $2 "]"; else print $2 }' /etc/resolv.conf 2>/dev/null || true)
resolvers=${resolvers% }
if [ -z "$resolvers" ]; then
  resolvers=127.0.0.11
fi

cat > "$OUT_FILE" <<EOF
set \$immich_swipe_proxy true;

location ^~ /api/ {
    resolver $resolvers valid=30s ipv6=off;
    set \$immich_upstream $url;
    proxy_pass \$immich_upstream;
    proxy_http_version 1.1;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
    proxy_ssl_server_name on;

    # Stream originals (videos) instead of buffering them in the container
    proxy_buffering off;
    proxy_request_buffering off;
    client_max_body_size 0;
}
EOF
log "built-in Immich proxy enabled: /api/ -> $url/api/ (resolver: $resolvers)"
