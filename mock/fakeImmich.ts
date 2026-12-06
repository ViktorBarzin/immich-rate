// In-memory stand-in for the parts of the Immich v3 API this app calls. Used by the tests and
// by `npm run dev:fake` (vite.config.ts), so the app can be driven without a real server.
// It records every request, so a test can check what the app sent.

import type { ImmichAsset, ImmichTag, MetadataSearchRequest, RatingWrite } from '../src/types/immich'

export interface FakeAsset {
  id: string
  takenAt: string
  type?: ImmichAsset['type']
  rating?: number | null
  isFavorite?: boolean
  albumIds?: string[]
  personIds?: string[]
  // Tag values (full paths) the photo carries
  tags?: string[]
  label?: string
}

export interface FakeRequest {
  method: string
  path: string
  body: unknown
}

export interface FakeResponse {
  status: number
  contentType: string
  body: string
}

interface StoredAsset {
  id: string
  takenAt: string
  type: ImmichAsset['type']
  rating: number | null
  isFavorite: boolean
  albumIds: string[]
  personIds: string[]
  tagIds: string[]
  label: string
}

const COLOURS = ['#2563eb', '#16a34a', '#d97706', '#db2777', '#7c3aed', '#0891b2', '#dc2626', '#4d7c0f']

function json(body: unknown, status = 200): FakeResponse {
  return { status, contentType: 'application/json', body: JSON.stringify(body) }
}

function toAsset(stored: StoredAsset): ImmichAsset {
  return {
    id: stored.id,
    deviceAssetId: `device-${stored.id}`,
    ownerId: 'owner-1',
    deviceId: 'fake',
    type: stored.type,
    originalPath: `/photos/${stored.label}.jpg`,
    originalFileName: `${stored.label}.jpg`,
    fileCreatedAt: stored.takenAt,
    fileModifiedAt: stored.takenAt,
    localDateTime: stored.takenAt,
    updatedAt: stored.takenAt,
    isFavorite: stored.isFavorite,
    isArchived: false,
    isTrashed: false,
    isOffline: false,
    hasMetadata: true,
    exifInfo: { rating: stored.rating },
  }
}

function thumbnail(stored: StoredAsset, index: number): FakeResponse {
  const colour = COLOURS[index % COLOURS.length]
  const body = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
<rect width="800" height="1000" fill="${colour}"/>
<text x="400" y="480" font-family="sans-serif" font-size="96" fill="#fff" text-anchor="middle">${stored.label}</text>
<text x="400" y="580" font-family="sans-serif" font-size="40" fill="#fff" text-anchor="middle">${stored.takenAt.slice(0, 19)}</text>
</svg>`
  return { status: 200, contentType: 'image/svg+xml', body }
}

function inDateFilter(value: string, filter: Record<string, string>): boolean {
  const time = Date.parse(value)
  if (filter.gt !== undefined && !(time > Date.parse(filter.gt))) return false
  if (filter.gte !== undefined && !(time >= Date.parse(filter.gte))) return false
  if (filter.lt !== undefined && !(time < Date.parse(filter.lt))) return false
  if (filter.lte !== undefined && !(time <= Date.parse(filter.lte))) return false
  return true
}

export function createFakeImmich(seed: FakeAsset[], extras: {
  albums?: { id: string; albumName: string; assetCount?: number }[]
  people?: { id: string; name: string }[]
} = {}) {
  const assets: StoredAsset[] = seed.map((asset) => ({
    id: asset.id,
    takenAt: asset.takenAt,
    type: asset.type ?? 'IMAGE',
    rating: asset.rating ?? null,
    isFavorite: asset.isFavorite ?? false,
    albumIds: asset.albumIds ?? [],
    personIds: asset.personIds ?? [],
    tagIds: [],
    label: asset.label ?? asset.id.slice(0, 8),
  }))
  const requests: FakeRequest[] = []
  const tags: ImmichTag[] = []

  // PUT /tags: finds or creates each tag, with its parents
  function upsertTag(value: string): ImmichTag {
    const existing = tags.find((tag) => tag.value === value)
    if (existing) return existing
    const slash = value.lastIndexOf('/')
    const parent = slash > 0 ? upsertTag(value.slice(0, slash)) : undefined
    const tag: ImmichTag = { id: `tag-${tags.length + 1}`, name: value.slice(slash + 1), value, parentId: parent?.id }
    tags.push(tag)
    return tag
  }
  for (const [index, asset] of assets.entries()) {
    asset.tagIds = (seed[index].tags ?? []).map((value) => upsertTag(value).id)
  }

  function tagAssets(method: string, tagId: string, body: { ids: string[] }): FakeResponse {
    if (!tags.some((tag) => tag.id === tagId)) return json({ message: 'Tag not found' }, 400)
    return json(
      body.ids.map((id) => {
        const asset = assets.find((item) => item.id === id)
        if (!asset) return { id, success: false, error: 'no_permission' }
        const has = asset.tagIds.includes(tagId)
        if (method === 'PUT' && has) return { id, success: false, error: 'duplicate' }
        if (method === 'DELETE' && !has) return { id, success: false, error: 'not_found' }
        asset.tagIds = method === 'PUT' ? [...asset.tagIds, tagId] : asset.tagIds.filter((item) => item !== tagId)
        return { id, success: true }
      })
    )
  }

  function search(body: MetadataSearchRequest): FakeResponse {
    const filter = body.filter ?? {}
    const size = body.size ?? 250
    let matches = assets.filter((asset) => {
      if (filter.rating && asset.rating !== filter.rating.eq) return false
      if (filter.isFavorite && asset.isFavorite !== filter.isFavorite.eq) return false
      if (filter.type && asset.type !== filter.type.eq) return false
      if (filter.albumIds && !filter.albumIds.any.some((id) => asset.albumIds.includes(id))) return false
      if (filter.personIds && !filter.personIds.any.some((id) => asset.personIds.includes(id))) return false
      const tagFilter = filter.tagIds
      if (tagFilter && 'none' in tagFilter && tagFilter.none.some((id) => asset.tagIds.includes(id))) return false
      if (tagFilter && 'any' in tagFilter && !tagFilter.any.some((id) => asset.tagIds.includes(id))) return false
      if (filter.takenAt && !inDateFilter(asset.takenAt, { ...filter.takenAt })) return false
      return true
    })
    const direction = body.orderBy?.direction === 'asc' ? 1 : -1
    matches = matches.sort(
      (a, b) => direction * (Date.parse(a.takenAt) - Date.parse(b.takenAt)) || a.id.localeCompare(b.id)
    )
    const page = matches.slice(0, size)
    return json({
      assets: {
        count: page.length,
        items: page.map(toAsset),
        nextCursor: matches.length > size ? 'more' : null,
      },
    })
  }

  function update(body: RatingWrite): FakeResponse {
    for (const asset of assets) {
      if (!body.ids.includes(asset.id)) continue
      if ('rating' in body) asset.rating = body.rating
      if ('isFavorite' in body) asset.isFavorite = body.isFavorite
    }
    return { status: 204, contentType: 'application/json', body: '' }
  }

  function handle(method: string, url: string, body: unknown): FakeResponse {
    const { pathname, searchParams } = new URL(url, 'http://fake.local')
    const path = pathname.replace(/^.*?\/api(?=\/)/, '')
    const query = searchParams.toString()
    requests.push({ method, path: path + (query ? `?${query}` : ''), body })

    if (method === 'GET' && path === '/users/me') return json({ id: 'owner-1', name: 'Fake User', email: 'fake@example.com' })
    if (method === 'POST' && path === '/search/metadata') return search(body as MetadataSearchRequest)
    if (method === 'PUT' && path === '/assets') return update(body as RatingWrite)
    if (method === 'PUT' && path === '/tags') return json((body as { tags: string[] }).tags.map(upsertTag))
    const tagged = /^\/tags\/([^/]+)\/assets$/.exec(path)
    if ((method === 'PUT' || method === 'DELETE') && tagged) return tagAssets(method, tagged[1], body as { ids: string[] })
    if (method === 'GET' && path === '/albums') return json(extras.albums ?? [])
    if (method === 'GET' && path === '/people') {
      return json({ people: extras.people ?? [], total: extras.people?.length ?? 0, hasNextPage: false })
    }
    const thumb = /^\/assets\/([^/]+)\/thumbnail$/.exec(path)
    if (method === 'GET' && thumb) {
      const index = assets.findIndex((asset) => asset.id === thumb[1])
      if (index >= 0) return thumbnail(assets[index], index)
    }
    const face = /^\/people\/([^/]+)\/thumbnail$/.exec(path)
    if (method === 'GET' && face) {
      const body = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><circle cx="32" cy="32" r="32" fill="#a1a1aa"/></svg>'
      return { status: 200, contentType: 'image/svg+xml', body }
    }
    return json({ message: `Not found: ${method} ${path}` }, 404)
  }

  function ratingOf(id: string): { rating: number | null; isFavorite: boolean } | undefined {
    const asset = assets.find((item) => item.id === id)
    return asset ? { rating: asset.rating, isFavorite: asset.isFavorite } : undefined
  }

  function tagId(value: string): string | undefined {
    return tags.find((tag) => tag.value === value)?.id
  }

  function tagsOf(id: string): string[] {
    const asset = assets.find((item) => item.id === id)
    return (asset?.tagIds ?? []).map((tagId) => tags.find((tag) => tag.id === tagId)?.value ?? tagId)
  }

  return { handle, requests, ratingOf, tagId, tagsOf }
}

export type FakeImmich = ReturnType<typeof createFakeImmich>

// Fixture for `npm run dev:fake`: a 3-photo burst, a rated photo, an album and a person
export const DEMO_ALBUM = { id: '3f1e2d4c-5b6a-4789-8abc-def012345678', albumName: 'Summer trip', assetCount: 3 }
export const DEMO_PERSON = { id: '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d', name: 'Anna' }

function demoId(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

export function demoAssets(): FakeAsset[] {
  return [
    { id: demoId(1), takenAt: '2026-12-05T18:30:00.000Z', label: 'Sunset' },
    { id: demoId(2), takenAt: '2026-12-05T14:00:02.000Z', label: 'Burst 1', albumIds: [DEMO_ALBUM.id], personIds: [DEMO_PERSON.id] },
    { id: demoId(3), takenAt: '2026-12-05T14:00:01.000Z', label: 'Burst 2', albumIds: [DEMO_ALBUM.id], personIds: [DEMO_PERSON.id] },
    { id: demoId(4), takenAt: '2026-12-05T14:00:00.000Z', label: 'Burst 3', albumIds: [DEMO_ALBUM.id] },
    { id: demoId(5), takenAt: '2026-12-04T09:15:00.000Z', label: 'Rated 3', rating: 3 },
    { id: demoId(6), takenAt: '2026-12-03T20:00:00.000Z', label: 'Favourite', isFavorite: true },
    { id: demoId(7), takenAt: '2026-12-02T11:00:00.000Z', label: 'Clip', type: 'VIDEO' },
    { id: demoId(8), takenAt: '2026-11-20T08:00:00.000Z', label: 'Beach', personIds: [DEMO_PERSON.id] },
    { id: demoId(9), takenAt: '2025-07-14T16:45:00.000Z', label: 'Mountain' },
    { id: demoId(10), takenAt: '2024-03-01T10:00:00.000Z', label: 'Old one' },
  ]
}
