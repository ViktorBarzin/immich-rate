# Immich Rate

Rate the photos in your [Immich](https://immich.app) library on a phone, one drag per photo.
Drag right for 1 to 5 stars, drag left to reject. Stars are stored as Immich's own rating, so
anything that reads Immich ratings can use them. A reject is stored in Immich as the tag
`Immich Rate/Rejected` (see "Why rejects are a tag").

Immich Rate is a fork of [immich-swipe](https://github.com/dev-nick421/immich-swipe) by
dev-nick421 and Hochgesand (MIT). It keeps immich-swipe's web app, sign-in, Docker image and
`/api` proxy, and replaces swipe-to-trash with rating. It never deletes or trashes a photo.

<p align="center">
  <img src="docs/screenshots/drag-4-stars.png" width="260" alt="Dragging a photo to 4 stars" />
  <img src="docs/screenshots/burst.png" width="260" alt="The photos of a burst" />
  <img src="docs/screenshots/queue.png" width="260" alt="Choosing the queue" />
</p>

> The screenshots use generated test images.

## How rating works

| Gesture | Stored in Immich | Favourite |
|---|---|---|
| Drag left of centre | tag `Immich Rate/Rejected`, no rating | off |
| Drag right, 1st to 5th step | 1 to 5 stars | on only at 5 |
| Flick down | none: skipped, comes back after the rest of the queue | unchanged |
| Tap | opens the burst | unchanged |

The label under your finger shows the value while you drag. Releasing near the centre does
nothing. The undo button puts back the old rating and favourite of every photo the last action
changed.

A **burst** is a run of photos taken less than 5 seconds apart. It shows as one card with a count
badge. The photo you rate gets the value, and its unrated burst-mates are rejected. Tap the card
to see all photos of the burst and pick a different one to rate.

### Why rejects are a tag

Immich's API takes -1 as "rejected", but Immich 3.4 cannot keep it. After each rating write it
writes the photo's sidecar file, then reads that file back, and the reader accepts only 1 to 5.
So a -1 turns back into "unrated" within a second, and the photo comes back to the queue. A tag
survives that read. The queue leaves out photos with the tag, and re-rating shows them as
rejected. Immich hides tags until a person turns on Tags in Account Settings.

On a computer, keys work too. `←` rejects at once. `→` moves the same slider a drag moves, one
star per press, and `←` takes a star back; the stars save 0.8 s after the last arrow, like
letting go of a drag (`Esc` cancels, `Enter` or `Space` saves at once). `1`-`5` save stars at once, `R` or `Backspace` reject, `↓` skips, `B` opens the burst,
`Ctrl+Z`, `Cmd+Z` or `U` undo.

## The queue

By default the queue holds every photo that has no rating and is not a favourite, newest first.
Videos never appear. The queue button in the header picks one source instead:

- an album,
- a date range: a year, a month, or from-to days,
- a person.

Two switches change the order and scope: **Oldest first**, and **Re-rate**, which also shows
rated photos with their current stars and turns burst grouping off. Each device remembers its
last choice; **Default queue** goes back to the whole library.

The app sends one `POST /api/search/metadata` per page:

```json
{
  "filter": { "rating": { "eq": null }, "isFavorite": { "eq": false }, "type": { "eq": "IMAGE" } },
  "orderBy": { "field": "fileCreatedAt", "direction": "desc" },
  "size": 100,
  "withExif": true
}
```

A source adds `albumIds`, `personIds` or `takenAt` to the filter. The next page continues from
the capture time of the last photo loaded (`takenAt.lte`), so photos rated in the meantime do not
shift the pages. Ratings are written with `PUT /api/assets` (`ids`, `rating`, `isFavorite`).

Immich v3.2 or newer is required for the `filter` search.

## Sign-in

Each person signs in with their own Immich API key. It stays in the browser's local storage.
The key needs these permissions: `user.read`, `asset.read`, `asset.view`, `asset.update`,
`album.read`, `person.read`, `tag.read`, `tag.create`, `tag.asset`.

## Running it

The Docker image serves the app with nginx and forwards `/api/` to Immich, so Immich needs no
CORS headers.

```sh
docker run -p 2293:80 \
  -e IMMICH_URL=http://immich-server:2283 \
  -e IMMICH_PUBLIC_URL=https://immich.example.com \
  ghcr.io/viktorbarzin/immich-rate:latest
```

| Variable | Required | Meaning |
|---|---|---|
| `IMMICH_URL` | yes, for the proxy | Where the container reaches Immich. Without it the browser calls Immich directly, which needs CORS headers on Immich. |
| `IMMICH_PUBLIC_URL` | no | The Immich URL as people open it. With it, the sign-in form asks only for an API key, and "Open in Immich" links there. |
| `IMMICH_RATE_USER_KEYS` | no | Path of a file with one `<email> <api key>` per line. See "Keys on the server". |

The two URLs take scheme, host and optional port only; the container stops at start with a
message if a value has another form.

### Keys on the server

Behind a reverse proxy that signs people in and sends `X-authentik-email` (Authentik forward
auth), the container can hold the API keys. For an email in the `IMMICH_RATE_USER_KEYS` file,
the proxy adds that person's key to every `/api/` request, and the page opens without the
sign-in form. The key never reaches the browser. People not in the file paste their own key as
before. A request marked `X-Auth-Fallback` (a break-glass sign-in) never gets a server key.

Use it only when every request reaches the container through that reverse proxy, and the proxy
removes `X-authentik-email` from client requests (Traefik `forwardAuth` with the header in
`authResponseHeaders` does). Otherwise anyone who can reach the container can send the header.
Restrict the container's network to the proxy, for example with a Kubernetes NetworkPolicy. `docker/smoke-test.sh <image>` checks a built image.

## Development

Node.js 20.19+ or 22.12+.

```sh
npm ci
npm test            # Vitest
npm run type-check
npm run build
npm run dev:fake    # the app against an in-memory Immich (mock/fakeImmich.ts)
```

`npm run dev:fake` answers `/api` with test photos: a 3-photo burst, a rated photo, a
favourite, a video, an album and a person. Any API key signs in. `GET /__fake/requests` lists
the requests the app sent. Plain `npm run dev` talks to a real Immich server.

## Licence

MIT, see [LICENSE](LICENSE). Copyright of the original immich-swipe code stays with its authors.
