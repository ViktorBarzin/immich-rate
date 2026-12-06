import type { DateFilter, MetadataSearchRequest, SearchFilter } from '@/types/immich'

export const PAGE_SIZE = 100

export type DateRange =
  | { type: 'year'; year: number }
  | { type: 'month'; year: number; month: number } // month 1-12
  | { type: 'custom'; from: string; to: string } // YYYY-MM-DD, both days included

export type QueueSource =
  | { type: 'library' }
  | { type: 'album'; albumId: string; albumName: string }
  | { type: 'person'; personId: string; personName: string }
  | { type: 'dates'; range: DateRange }

export interface QueueSettings {
  source: QueueSource
  oldestFirst: boolean
  // Also show rated photos (with their stars); turns burst grouping off
  rerate: boolean
}

export const DEFAULT_QUEUE: QueueSettings = { source: { type: 'library' }, oldestFirst: false, rerate: false }

// Where the next page starts: the capture time of the last photo already loaded. Not strict
// includes photos taken at that same moment (the queue drops the ones it has seen).
export interface PageBoundary {
  at: string
  strict: boolean
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

function parseDay(value: string): Date | null {
  const match = DAY.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null
}

// Start (included) and end (excluded) of a range, as instants of the device's local midnight
export function dateRangeBounds(range: DateRange): { gte: string; lt: string } {
  if (range.type === 'year') {
    return { gte: new Date(range.year, 0, 1).toISOString(), lt: new Date(range.year + 1, 0, 1).toISOString() }
  }
  if (range.type === 'month') {
    return {
      gte: new Date(range.year, range.month - 1, 1).toISOString(),
      lt: new Date(range.year, range.month, 1).toISOString(),
    }
  }
  const from = parseDay(range.from) ?? new Date(0)
  const to = parseDay(range.to) ?? from
  const [first, last] = from <= to ? [from, to] : [to, from]
  const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1)
  return { gte: first.toISOString(), lt: end.toISOString() }
}

function takenAtFilter(settings: QueueSettings, boundary?: PageBoundary): DateFilter | undefined {
  const range: DateFilter = settings.source.type === 'dates' ? dateRangeBounds(settings.source.range) : {}
  if (boundary) {
    // The boundary lies inside the range, so it replaces the range's end in reading direction
    if (settings.oldestFirst) {
      delete range.gte
      if (boundary.strict) range.gt = boundary.at
      else range.gte = boundary.at
    } else {
      delete range.lt
      if (boundary.strict) range.lt = boundary.at
      else range.lte = boundary.at
    }
  }
  return Object.keys(range).length > 0 ? range : undefined
}

// POST /search/metadata body for one page of the queue. `rejectTagId` is the reject tag
// (lib/actions.ts), whose photos the queue leaves out unless re-rating.
export function buildSearchRequest(
  settings: QueueSettings,
  rejectTagId: string,
  boundary?: PageBoundary,
  size: number = PAGE_SIZE
): MetadataSearchRequest {
  const filter: SearchFilter = {}
  if (!settings.rerate) {
    filter.rating = { eq: null }
    filter.isFavorite = { eq: false }
  }
  filter.type = { eq: 'IMAGE' }
  if (!settings.rerate) filter.tagIds = { none: [rejectTagId] }

  const { source } = settings
  if (source.type === 'album') filter.albumIds = { any: [source.albumId] }
  if (source.type === 'person') filter.personIds = { any: [source.personId] }
  const takenAt = takenAtFilter(settings, boundary)
  if (takenAt) filter.takenAt = takenAt

  return {
    filter,
    orderBy: { field: 'fileCreatedAt', direction: settings.oldestFirst ? 'asc' : 'desc' },
    size,
    withExif: true,
  }
}

// The rejected photos of the same page. Search results do not list tags, so re-rating asks for
// these separately. The rejected photos of a page come first in this answer and number at most
// `size`, so it holds all of them.
export function buildRejectedRequest(
  settings: QueueSettings,
  rejectTagId: string,
  boundary: PageBoundary | undefined,
  size: number
): MetadataSearchRequest {
  const request = buildSearchRequest(settings, rejectTagId, boundary, size)
  return { ...request, filter: { ...request.filter, tagIds: { any: [rejectTagId] } } }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isYear(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1800 && value <= 3000
}

function parseRange(value: unknown): DateRange | null {
  if (!isRecord(value)) return null
  if (value.type === 'year' && isYear(value.year)) return { type: 'year', year: value.year }
  if (
    value.type === 'month' &&
    isYear(value.year) &&
    typeof value.month === 'number' &&
    Number.isInteger(value.month) &&
    value.month >= 1 &&
    value.month <= 12
  ) {
    return { type: 'month', year: value.year, month: value.month }
  }
  if (
    value.type === 'custom' &&
    typeof value.from === 'string' &&
    typeof value.to === 'string' &&
    parseDay(value.from) &&
    parseDay(value.to)
  ) {
    return { type: 'custom', from: value.from, to: value.to }
  }
  return null
}

function parseSource(value: unknown): QueueSource | null {
  if (!isRecord(value)) return null
  if (value.type === 'library') return { type: 'library' }
  if (value.type === 'album' && typeof value.albumId === 'string' && value.albumId) {
    return { type: 'album', albumId: value.albumId, albumName: typeof value.albumName === 'string' ? value.albumName : 'Album' }
  }
  if (value.type === 'person' && typeof value.personId === 'string' && value.personId) {
    return {
      type: 'person',
      personId: value.personId,
      personName: typeof value.personName === 'string' ? value.personName : 'Person',
    }
  }
  if (value.type === 'dates') {
    const range = parseRange(value.range)
    return range ? { type: 'dates', range } : null
  }
  return null
}

// Queue settings from localStorage; anything unreadable means the default queue
export function parseQueueSettings(value: unknown): QueueSettings {
  if (!isRecord(value)) return { ...DEFAULT_QUEUE }
  const source = parseSource(value.source)
  if (!source) return { ...DEFAULT_QUEUE }
  return { source, oldestFirst: value.oldestFirst === true, rerate: value.rerate === true }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function sourceLabel(source: QueueSource): string {
  if (source.type === 'library') return 'Library'
  if (source.type === 'album') return source.albumName
  if (source.type === 'person') return source.personName
  const { range } = source
  if (range.type === 'year') return String(range.year)
  if (range.type === 'month') return `${MONTHS[range.month - 1]} ${range.year}`
  return `${range.from} to ${range.to}`
}

export function isDefaultQueue(settings: QueueSettings): boolean {
  return settings.source.type === 'library' && !settings.oldestFirst && !settings.rerate
}
