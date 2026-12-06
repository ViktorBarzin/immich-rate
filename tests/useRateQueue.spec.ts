import { createPinia, setActivePinia } from 'pinia'
import { vi } from 'vitest'
import { useRateQueue } from '@/composables/useRateQueue'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'
import { useSkippedStore } from '@/stores/skipped'
import { createFakeImmich } from '../mock/fakeImmich'
import type { FakeAsset, FakeImmich } from '../mock/fakeImmich'
import type { MetadataSearchRequest } from '@/types/immich'
import { at } from './helpers'

let fake: FakeImmich

function serve(assets: FakeAsset[]) {
  fake = createFakeImmich(assets)
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      const response = fake.handle(init?.method ?? 'GET', String(input), body)
      return new Response(response.body || null, {
        status: response.status,
        headers: { 'Content-Type': response.contentType },
      })
    })
  )
}

const searches = () =>
  fake.requests.filter((r) => r.path === '/search/metadata').map((r) => r.body as MetadataSearchRequest)
const writes = () => fake.requests.filter((r) => r.method === 'PUT').map((r) => r.body)
const shownIds = (queue: ReturnType<typeof useRateQueue>) => queue.card.value?.assets.map((asset) => asset.id)

describe('useRateQueue', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setConfig('http://immich.example.com', 'api-key', 'Alice')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('starts with the newest unrated, unfavourited photo of the library', async () => {
    serve([
      { id: 'old', takenAt: at(0) },
      { id: 'new', takenAt: at(100) },
      { id: 'rated', takenAt: at(200), rating: 2 },
      { id: 'fav', takenAt: at(300), isFavorite: true },
      { id: 'video', takenAt: at(400), type: 'VIDEO' },
    ])
    const queue = useRateQueue()
    await queue.start()

    expect(queue.shownAsset.value?.id).toBe('new')
    expect(searches()[0]).toEqual({
      filter: { rating: { eq: null }, isFavorite: { eq: false }, type: { eq: 'IMAGE' } },
      orderBy: { field: 'fileCreatedAt', direction: 'desc' },
      size: 100,
      withExif: true,
    })
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe('http://immich.example.com/api/search/metadata')
  })

  it('rating writes the value and moves to the next photo', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()

    await queue.rate(4)
    await queue.flush()

    expect(writes()).toEqual([{ ids: ['a'], rating: 4, isFavorite: false }])
    expect(fake.ratingOf('a')).toEqual({ rating: 4, isFavorite: false })
    expect(queue.shownAsset.value?.id).toBe('b')
  })

  it('5 stars also makes the photo a favourite; reject clears it', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()
    await queue.rate(5)
    await queue.rate(-1)
    await queue.flush()

    expect(writes()).toEqual([
      { ids: ['a'], rating: 5, isFavorite: true },
      { ids: ['b'], rating: -1, isFavorite: false },
    ])
  })

  it('shows a burst as one card and rejects the unrated burst-mates of the rated photo', async () => {
    serve([
      { id: 'b1', takenAt: at(102) },
      { id: 'b2', takenAt: at(101) },
      { id: 'b3', takenAt: at(100) },
      { id: 'next', takenAt: at(0) },
    ])
    const queue = useRateQueue()
    await queue.start()
    expect(shownIds(queue)).toEqual(['b1', 'b2', 'b3'])
    expect(queue.shownAsset.value?.id).toBe('b1')

    await queue.rate(4)
    await queue.flush()

    expect(writes()).toEqual([
      { ids: ['b1'], rating: 4, isFavorite: false },
      { ids: ['b2', 'b3'], rating: -1, isFavorite: false },
    ])
    expect(queue.shownAsset.value?.id).toBe('next')
  })

  it('rating a photo picked from the burst gives it the value and rejects the others', async () => {
    serve([{ id: 'b1', takenAt: at(102) }, { id: 'b2', takenAt: at(101) }, { id: 'b3', takenAt: at(100) }])
    const queue = useRateQueue()
    await queue.start()

    queue.showMember(2)
    expect(queue.shownAsset.value?.id).toBe('b3')
    await queue.rate(5)
    await queue.flush()

    expect(writes()).toEqual([
      { ids: ['b3'], rating: 5, isFavorite: true },
      { ids: ['b1', 'b2'], rating: -1, isFavorite: false },
    ])
  })

  it('undo restores rating and favourite of every photo the action changed and shows the card again', async () => {
    serve([{ id: 'b1', takenAt: at(102) }, { id: 'b2', takenAt: at(101) }, { id: 'next', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()
    await queue.rate(5)
    expect(queue.canUndo.value).toBe(true)

    await queue.undo()
    await queue.flush()

    // Both photos were unrated before, so one write restores both
    expect(writes().slice(2)).toEqual([{ ids: ['b1', 'b2'], rating: null, isFavorite: false }])
    expect(fake.ratingOf('b1')).toEqual({ rating: null, isFavorite: false })
    expect(fake.ratingOf('b2')).toEqual({ rating: null, isFavorite: false })
    expect(shownIds(queue)).toEqual(['b1', 'b2'])
    expect(queue.canUndo.value).toBe(false)
  })

  it('re-rate shows rated photos one by one and undo puts back the old stars', async () => {
    serve([
      { id: 'fav', takenAt: at(101), rating: 5, isFavorite: true },
      { id: 'two', takenAt: at(100), rating: 2 },
    ])
    usePreferencesStore().setQueue({ source: { type: 'library' }, oldestFirst: false, rerate: true })
    const queue = useRateQueue()
    await queue.start()

    expect(searches()[0].filter).toEqual({ type: { eq: 'IMAGE' } })
    expect(shownIds(queue)).toEqual(['fav'])
    await queue.rate(3)
    await queue.undo()
    await queue.flush()

    expect(writes()).toEqual([
      { ids: ['fav'], rating: 3, isFavorite: false },
      { ids: ['fav'], rating: 5, isFavorite: true },
    ])
  })

  it('skip leaves the photo unrated, remembers it, and shows it again only when the queue wraps', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()

    queue.skip()
    expect(queue.shownAsset.value?.id).toBe('b')
    expect(useSkippedStore().has('a')).toBe(true)
    expect(writes()).toEqual([])

    // A reload does not bring it back
    setActivePinia(createPinia())
    useAuthStore().setConfig('http://immich.example.com', 'api-key', 'Alice')
    const reloaded = useRateQueue()
    await reloaded.start()
    expect(reloaded.shownAsset.value?.id).toBe('b')

    // Rating the last photo wraps the queue: the skipped photo is back
    await reloaded.rate(3)
    await reloaded.flush()
    expect(reloaded.shownAsset.value?.id).toBe('a')
    expect(useSkippedStore().has('a')).toBe(false)
  })

  it('undo of a skip brings the photo back', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()
    queue.skip()
    await queue.undo()
    expect(queue.shownAsset.value?.id).toBe('a')
    expect(useSkippedStore().has('a')).toBe(false)
  })

  it('reports done when nothing is left to rate', async () => {
    serve([{ id: 'a', takenAt: at(100) }])
    const queue = useRateQueue()
    await queue.start()
    await queue.rate(2)
    await queue.flush()
    expect(queue.card.value).toBeNull()
    expect(queue.done.value).toBe(true)
  })

  it('keeps a burst whole across a page boundary and pages on by capture time', async () => {
    serve([
      { id: 'a', takenAt: at(200) },
      { id: 'b1', takenAt: at(102) },
      { id: 'b2', takenAt: at(101) }, // page 1 ends here
      { id: 'b3', takenAt: at(100) },
      { id: 'c', takenAt: at(0) },
    ])
    const queue = useRateQueue({ pageSize: 3 })
    await queue.start()
    expect(shownIds(queue)).toEqual(['a'])
    await queue.rate(1)
    await queue.flush()

    expect(shownIds(queue)).toEqual(['b1', 'b2', 'b3'])
    // The second page starts at the capture time of the last photo already loaded
    expect(searches()[1].filter?.takenAt).toEqual({ lte: at(101) })
  })

  it('moves past a full page of photos taken at the same moment', async () => {
    serve([
      { id: 's1', takenAt: at(50) },
      { id: 's2', takenAt: at(50) },
      { id: 'later', takenAt: at(0) },
    ])
    useSkippedStore().add(['s1', 's2'])
    const queue = useRateQueue({ pageSize: 2 })
    await queue.start()
    expect(queue.shownAsset.value?.id).toBe('later')
    expect(searches().map((body) => body.filter?.takenAt)).toEqual([undefined, { lte: at(50) }, { lt: at(50) }])
  })

  it('puts the card back and reports the error when a write fails', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()
    const handle = fake.handle
    fake.handle = (method, url, body) =>
      method === 'PUT' ? { status: 500, contentType: 'application/json', body: '{"message":"boom"}' } : handle(method, url, body)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    await queue.rate(4)
    await queue.flush()

    expect(queue.shownAsset.value?.id).toBe('a')
    expect(queue.canUndo.value).toBe(false)
    vi.restoreAllMocks()
  })

  it('never deletes or trashes anything', async () => {
    serve([{ id: 'a', takenAt: at(100) }, { id: 'b', takenAt: at(0) }])
    const queue = useRateQueue()
    await queue.start()
    await queue.rate(-1)
    queue.skip()
    await queue.undo()
    await queue.undo()
    await queue.flush()
    expect(fake.requests.filter((r) => r.method === 'DELETE' || r.path.includes('trash'))).toEqual([])
  })

  it('uses the built-in proxy on the app origin when /config.js enables it', async () => {
    window.__IMMICH_SWIPE__ = { proxy: true }
    try {
      setActivePinia(createPinia())
      useAuthStore().setConfig('https://immich.example.com', 'api-key', 'Alice')
      serve([{ id: 'a', takenAt: at(100) }])
      const queue = useRateQueue()
      await queue.start()
      expect(String(vi.mocked(fetch).mock.calls[0][0])).toBe(`${window.location.origin}/api/search/metadata`)
    } finally {
      delete window.__IMMICH_SWIPE__
    }
  })
})
