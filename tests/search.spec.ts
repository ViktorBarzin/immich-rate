import { DEFAULT_QUEUE, PAGE_SIZE, buildSearchRequest, dateRangeBounds, parseQueueSettings } from '@/lib/search'
import type { QueueSettings } from '@/lib/search'

const ALBUM = '6f1d1c38-1b4f-4f9a-9a52-3c3b2f1e0a11'
const PERSON = '0b6c3d1e-2a4b-4c5d-8e6f-7a8b9c0d1e2f'

// Local midnight, as the person's phone sees it
const local = (y: number, m: number, d: number) => new Date(y, m - 1, d).toISOString()

describe('buildSearchRequest', () => {
  it('default queue: unrated, unfavourited images of the whole library, newest first', () => {
    expect(buildSearchRequest(DEFAULT_QUEUE)).toEqual({
      filter: {
        rating: { eq: null },
        isFavorite: { eq: false },
        type: { eq: 'IMAGE' },
      },
      orderBy: { field: 'fileCreatedAt', direction: 'desc' },
      size: PAGE_SIZE,
      withExif: true,
    })
  })

  it('album source adds albumIds', () => {
    const settings: QueueSettings = { ...DEFAULT_QUEUE, source: { type: 'album', albumId: ALBUM, albumName: 'Trip' } }
    expect(buildSearchRequest(settings).filter).toEqual({
      rating: { eq: null },
      isFavorite: { eq: false },
      type: { eq: 'IMAGE' },
      albumIds: { any: [ALBUM] },
    })
  })

  it('person source adds personIds', () => {
    const settings: QueueSettings = { ...DEFAULT_QUEUE, source: { type: 'person', personId: PERSON, personName: 'Anna' } }
    expect(buildSearchRequest(settings).filter?.personIds).toEqual({ any: [PERSON] })
  })

  it('date sources add takenAt from local midnight to the next local midnight', () => {
    const year: QueueSettings = { ...DEFAULT_QUEUE, source: { type: 'dates', range: { type: 'year', year: 2023 } } }
    expect(buildSearchRequest(year).filter?.takenAt).toEqual({ gte: local(2023, 1, 1), lt: local(2024, 1, 1) })

    const december: QueueSettings = { ...DEFAULT_QUEUE, source: { type: 'dates', range: { type: 'month', year: 2023, month: 12 } } }
    expect(buildSearchRequest(december).filter?.takenAt).toEqual({ gte: local(2023, 12, 1), lt: local(2024, 1, 1) })

    const custom: QueueSettings = {
      ...DEFAULT_QUEUE,
      source: { type: 'dates', range: { type: 'custom', from: '2024-02-27', to: '2024-03-02' } },
    }
    expect(buildSearchRequest(custom).filter?.takenAt).toEqual({ gte: local(2024, 2, 27), lt: local(2024, 3, 3) })
  })

  it('oldest first reverses the order', () => {
    expect(buildSearchRequest({ ...DEFAULT_QUEUE, oldestFirst: true }).orderBy).toEqual({
      field: 'fileCreatedAt',
      direction: 'asc',
    })
  })

  it('re-rate drops the rating and favourite filters', () => {
    const settings: QueueSettings = { ...DEFAULT_QUEUE, rerate: true, source: { type: 'album', albumId: ALBUM, albumName: 'Trip' } }
    expect(buildSearchRequest(settings).filter).toEqual({ type: { eq: 'IMAGE' }, albumIds: { any: [ALBUM] } })
  })

  describe('next page after a boundary time', () => {
    const boundary = '2024-05-01T10:00:00.000Z'

    it('newest first continues at or before the boundary', () => {
      expect(buildSearchRequest(DEFAULT_QUEUE, { at: boundary, strict: false }).filter?.takenAt).toEqual({ lte: boundary })
      expect(buildSearchRequest(DEFAULT_QUEUE, { at: boundary, strict: true }).filter?.takenAt).toEqual({ lt: boundary })
    })

    it('oldest first continues at or after the boundary', () => {
      const settings = { ...DEFAULT_QUEUE, oldestFirst: true }
      expect(buildSearchRequest(settings, { at: boundary, strict: false }).filter?.takenAt).toEqual({ gte: boundary })
      expect(buildSearchRequest(settings, { at: boundary, strict: true }).filter?.takenAt).toEqual({ gt: boundary })
    })

    it('keeps the other end of a date range', () => {
      const year: QueueSettings = { ...DEFAULT_QUEUE, source: { type: 'dates', range: { type: 'year', year: 2024 } } }
      expect(buildSearchRequest(year, { at: boundary, strict: false }).filter?.takenAt).toEqual({
        gte: local(2024, 1, 1),
        lte: boundary,
      })
      expect(buildSearchRequest({ ...year, oldestFirst: true }, { at: boundary, strict: false }).filter?.takenAt).toEqual({
        gte: boundary,
        lt: local(2025, 1, 1),
      })
    })
  })
})

describe('dateRangeBounds', () => {
  it('accepts a custom range given backwards', () => {
    expect(dateRangeBounds({ type: 'custom', from: '2024-03-02', to: '2024-02-27' })).toEqual({
      gte: local(2024, 2, 27),
      lt: local(2024, 3, 3),
    })
  })
})

describe('parseQueueSettings', () => {
  it('falls back to the default queue for missing or broken data', () => {
    expect(parseQueueSettings(undefined)).toEqual(DEFAULT_QUEUE)
    expect(parseQueueSettings('nonsense')).toEqual(DEFAULT_QUEUE)
    expect(parseQueueSettings({ source: { type: 'album' } })).toEqual(DEFAULT_QUEUE)
    expect(parseQueueSettings({ source: { type: 'dates', range: { type: 'month', year: 2024, month: 13 } } })).toEqual(
      DEFAULT_QUEUE
    )
  })

  it('round-trips every source and both toggles', () => {
    const settings: QueueSettings[] = [
      { source: { type: 'library' }, oldestFirst: true, rerate: true },
      { source: { type: 'album', albumId: ALBUM, albumName: 'Trip' }, oldestFirst: false, rerate: false },
      { source: { type: 'person', personId: PERSON, personName: 'Anna' }, oldestFirst: false, rerate: true },
      { source: { type: 'dates', range: { type: 'year', year: 2020 } }, oldestFirst: true, rerate: false },
      { source: { type: 'dates', range: { type: 'month', year: 2020, month: 2 } }, oldestFirst: false, rerate: false },
      { source: { type: 'dates', range: { type: 'custom', from: '2020-01-01', to: '2020-01-31' } }, oldestFirst: false, rerate: false },
    ]
    for (const value of settings) {
      expect(parseQueueSettings(JSON.parse(JSON.stringify(value)))).toEqual(value)
    }
  })
})
