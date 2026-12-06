# Build stage
# Runs on the build machine's platform: dist/ is plain JS/CSS, the same for every target, and
# npm under QEMU emulation (multi-arch builds) crashes randomly.
FROM --platform=$BUILDPLATFORM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM nginx:alpine

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/immich-rate-user-keys.conf /etc/nginx/conf.d/immich-rate-user-keys.conf

# Runtime config (built-in Immich API proxy from IMMICH_URL, Immich link from IMMICH_PUBLIC_URL),
# runs before nginx starts. sed: tolerate CRLF line endings from Windows checkouts.
COPY docker/40-immich-swipe.sh /docker-entrypoint.d/40-immich-swipe.sh
RUN sed -i 's/\r$//' /docker-entrypoint.d/40-immich-swipe.sh && chmod +x /docker-entrypoint.d/40-immich-swipe.sh

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
