# Immich Rate: notes for agents

A fork of immich-swipe (MIT, https://github.com/dev-nick421/immich-swipe, forked at 6047079).
Vue 3 + Pinia + Tailwind 4 + TypeScript on Vite, no backend. People rate Immich photos by
dragging: right 1-5 stars, left reject (tag `Immich Rate/Rejected`), down skip, tap opens a burst. The app must never
delete or trash an asset.

## Where things are

- `src/lib/` pure logic, fully unit-tested:
  - `gesture.ts` drag offset to rating (dead zone, star steps), axis lock, skip flick, tap.
  - `bursts.ts` grouping by capture time (< 5 s apart), holding back the last group of a page.
  - `search.ts` queue settings, `POST /search/metadata` body, date ranges, label, parsing.
  - `actions.ts` what an action writes (shown photo + unrated burst-mates, favourite = 5 stars)
    and what undo writes back.
  - `keys.ts` computer keys: → moves the slider (← takes a star back, or rejects at once with no
    stars showing), 1-5 and R save at once, Ctrl/Cmd+Z undo.
    `src/composables/useKeySlider.ts` saves the slider value 0.8 s after the last arrow.
- `src/composables/useRateQueue.ts` the queue: keyset paging by `fileCreatedAt` (not Immich's
  cursor, which would shift while photos leave the unrated set), cards, serialized writes, undo,
  skip and wrap-around.
- `src/composables/useRateGesture.ts` pointer events on the card; a tap is reported from the
  following `click` so a sheet it opens is not closed by that click.
- `src/composables/useImmich.ts` API client (`x-api-key`), error texts, albums, people.
- `src/stores/` auth (pasted key, or server key mode with no key in the browser), preferences (queue per device), skipped photos, ui.
- `mock/fakeImmich.ts` in-memory Immich for tests and `npm run dev:fake`.
- `docker/40-immich-swipe.sh` writes the nginx runtime config: `/api/` proxy to `IMMICH_URL`,
  and `IMMICH_PUBLIC_URL` into `/config.js` (`window.__IMMICH_SWIPE__ = { proxy, serverUrl, serverKey }`).
  With `IMMICH_RATE_USER_KEYS` it also writes `conf.d/immich-rate-user-keys.conf`, a map from
  `X-authentik-email` to an API key that the proxy sets as `x-api-key` (README, "Keys on the server").

## Rules

- Test first for logic in `src/lib/` and the queue (`tests/`, Vitest + jsdom).
- `npm test`, `npm run type-check` and `npm run build` must pass. No `any`, no suppressions.
- Ratings: stars are Immich's 1-5 rating. Write with `PUT /assets`
  `{ ids, rating, isFavorite }`. Read the current value from `exifInfo.rating`
  (search with `withExif: true`).
- Rejects are the tag `Immich Rate/Rejected` (`REJECT_TAG` in `src/lib/actions.ts`), not -1:
  Immich 3.4 re-reads the sidecar after each write and drops -1 (README, "Why rejects are a
  tag"). `PUT /tags` finds or creates it; `PUT`/`DELETE /tags/{id}/assets` adds and removes it.
  Search results carry no tags, so the queue filters with `tagIds.none`, and re-rating asks for
  the page's rejected photos with `tagIds.any`.
- Preset users baked into the bundle (upstream's `VITE_USER_*`) were removed on purpose: the
  bundle is public. Each person signs in with their own API key.
- Local storage keys keep upstream's `immich-swipe-` prefix.
- CI: the canonical repo is Forgejo `viktor/immich-rate`; GitHub is a one-way mirror that builds
  the image. Do not commit on GitHub.
