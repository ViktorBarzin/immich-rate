# Immich Rate Constitution

## Core Principles

### Never delete a photo
The app never deletes or trashes an Immich asset. Every action writes only a rating, the favourite flag or the reject tag, and undo can put each one back.

### Ratings live in Immich's own fields
Stars are Immich's 1-5 rating, written with `PUT /assets` and read from `exifInfo.rating`, so any tool that reads Immich ratings can use them. A reject is the tag `Immich Rate/Rejected`, not -1, because Immich 3.4 drops -1 when it reads the sidecar back.

### A browser app with no backend
The app is a static Vue bundle served by nginx, which only proxies `/api/` to Immich. Any state of its own lives in the browser or in Immich. The bundle is public, so it never holds an API key: each person uses their own key, pasted or mapped on the server.

### Logic is pure and tested first
Gesture, burst, search and action rules live as pure functions in `src/lib/`, and the queue in `src/composables/useRateQueue.ts`. They are built test-first with Vitest against the in-memory Immich in `mock/`. `npm test`, `npm run type-check` and `npm run build` pass on every commit.

### A fork that keeps upstream's shape
Immich Rate is an MIT fork of immich-swipe and keeps its web app, sign-in, Docker image, `/api` proxy and `immich-swipe-` local storage keys. Forgejo `viktor/immich-rate` is the canonical repo; GitHub is a one-way mirror.

Working rules for agents live in AGENTS.md; this file holds only what a plan for this repo must respect.

**Version**: 1.0.0 | **Ratified**: 2026-12-12 | **Last Amended**: 2026-12-12
