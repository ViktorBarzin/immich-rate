# Build stage
# Runs on the build machine's platform: dist/ is plain JS/CSS, the same for every target, and
# npm under QEMU emulation (multi-arch builds) crashes randomly.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/immich-rate-user-keys.conf /etc/nginx/conf.d/immich-rate-user-keys.conf

# Runtime config (built-in Immich API proxy from IMMICH_URL, Immich link from IMMICH_PUBLIC_URL),
# runs before nginx starts. sed: tolerate CRLF line endings from Windows checkouts.
COPY docker/40-immich-swipe.sh /docker-entrypoint.d/40-immich-swipe.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-immich-swipe.sh && chmod +x /docker-entrypoint.d/40-immich-swipe.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
