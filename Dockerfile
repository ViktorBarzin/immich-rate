# Build stage
# Runs on the build machine's platform: dist/ is plain JS/CSS, the same for every target, and
# npm under QEMU emulation (multi-arch builds) crashes randomly.
FROM --platform=$BUILDPLATFORM node:22-alpine@sha256:2dcba0c1231f6aeb65339ab6c76a46f4c1e5f697de5a48243abdcbf50edbc498 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine@sha256:15306c4d74667b1bc983f3683fd35331b2eceb1325c860df6905b568b3a0ebbb

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/immich-rate-user-keys.conf /etc/nginx/conf.d/immich-rate-user-keys.conf

# Runtime config (built-in Immich API proxy from IMMICH_URL, Immich link from IMMICH_PUBLIC_URL),
# runs before nginx starts. sed: tolerate CRLF line endings from Windows checkouts.
COPY docker/40-immich-swipe.sh /docker-entrypoint.d/40-immich-swipe.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-immich-swipe.sh && chmod +x /docker-entrypoint.d/40-immich-swipe.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
