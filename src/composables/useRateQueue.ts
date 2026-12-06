import { computed, ref, shallowRef } from 'vue'
import { useImmich } from '@/composables/useImmich'
import { usePreferencesStore } from '@/stores/preferences'
import { useSkippedStore } from '@/stores/skipped'
import { useUiStore } from '@/stores/ui'
import { REJECT_TAG, isUnrated, planRating, ratingStateOf, undoWrites, writesFor } from '@/lib/actions'
import type { AssetChange, AssetWrites, RatedAsset } from '@/lib/actions'
import { cutCompleteGroups } from '@/lib/bursts'
import { PAGE_SIZE, buildRejectedRequest, buildSearchRequest } from '@/lib/search'
import type { PageBoundary } from '@/lib/search'
import { ratingLabel } from '@/lib/rating'
import type { Rating } from '@/lib/rating'
import type { ImmichAsset, ImmichTag, MetadataSearchResponse } from '@/types/immich'

// One card on screen: a single photo, or a burst. `shown` is the photo the card displays and
// a rating applies to.
export interface QueueCard {
  assets: ImmichAsset[]
  shown: number
  // Ids of its photos that carry the reject tag (only re-rating shows those)
  rejected: string[]
}

type Action = { kind: 'rate'; card: QueueCard; changes: AssetChange[]; rating: Rating } | { kind: 'skip'; card: QueueCard }

// Cards kept loaded ahead, so the next photo is ready when the person rates
const LOW_WATER = 3

// The rating queue: pages through POST /search/metadata by capture time, groups bursts into
// cards, writes ratings with PUT /assets and rejects as a tag, and undoes them. It never deletes
// or trashes a photo.
export function useRateQueue(options: { pageSize?: number } = {}) {
  const pageSize = options.pageSize ?? PAGE_SIZE
  const { apiRequest } = useImmich()
  const preferences = usePreferencesStore()
  const skipped = useSkippedStore()
  const ui = useUiStore()

  const cards = shallowRef<QueueCard[]>([])
  const history = shallowRef<Action[]>([])
  const error = ref<string | null>(null)
  const loading = ref(false)
  const done = ref(false)

  // Paging state of the current pass through the queue
  let rest: ImmichAsset[] = []
  let seen = new Set<string>()
  let boundary: PageBoundary | undefined
  let exhausted = false
  let generation = 0
  let filling: Promise<void> | null = null
  let writes: Promise<void> = Promise.resolve()
  let rejectTagId: string | null = null
  // Photos loaded so far that carry the reject tag; only re-rating shows them
  let rejected = new Set<string>()

  const card = computed(() => cards.value[0] ?? null)
  const upcoming = computed(() => cards.value[1] ?? null)
  const shownAsset = computed(() => (card.value ? card.value.assets[card.value.shown] ?? null : null))
  const canUndo = computed(() => history.value.length > 0)

  function setCards(next: QueueCard[]) {
    cards.value = next
  }

  function rated(asset: ImmichAsset): RatedAsset {
    return { id: asset.id, state: ratingStateOf(asset, rejected.has(asset.id)) }
  }

  // Finds or creates the reject tag (PUT /tags is an upsert)
  async function rejectTag(): Promise<string> {
    if (rejectTagId) return rejectTagId
    let tags: ImmichTag[]
    try {
      tags = await apiRequest<ImmichTag[]>('/tags', { method: 'PUT', body: JSON.stringify({ tags: [REJECT_TAG] }) })
    } catch (e) {
      const reason = e instanceof Error ? e.message : 'unknown error'
      throw new Error(`Rejects are kept as an Immich tag, so the API key needs tag.read, tag.create and tag.asset. ${reason}`)
    }
    const tag = tags.find((item) => item.value === REJECT_TAG)
    if (!tag) throw new Error(`Immich did not return the tag "${REJECT_TAG}"`)
    rejectTagId = tag.id
    return tag.id
  }

  function resetPass() {
    rest = []
    seen = new Set()
    rejected = new Set()
    boundary = undefined
    exhausted = false
  }

  function wanted(asset: ImmichAsset): boolean {
    if (asset.type !== 'IMAGE' || skipped.has(asset.id)) return false
    // The server filters these out already; this guards against a server that ignores the filter
    return preferences.queue.rerate || isUnrated(rated(asset).state)
  }

  async function fetchPage(gen: number): Promise<void> {
    const settings = preferences.queue
    // Ratings in flight must land first, or the server still lists those photos as unrated
    await writes
    const tagId = await rejectTag()
    const search = (body: unknown) =>
      apiRequest<MetadataSearchResponse>('/search/metadata', { method: 'POST', body: JSON.stringify(body) })
    const [response, rejectedPage] = await Promise.all([
      search(buildSearchRequest(settings, tagId, boundary, pageSize)),
      settings.rerate ? search(buildRejectedRequest(settings, tagId, boundary, pageSize)) : null,
    ])
    if (gen !== generation) return
    for (const asset of rejectedPage?.assets?.items ?? []) rejected.add(asset.id)

    const items = response.assets?.items ?? []
    const nextCursor = response.assets?.nextCursor
    const hasMore = nextCursor === undefined ? items.length >= pageSize : nextCursor !== null
    const fresh = items.filter((asset) => !seen.has(asset.id))
    for (const asset of fresh) seen.add(asset.id)

    const last = items[items.length - 1]
    if (last) {
      // A full page of photos already seen (all taken at the same moment): step past that moment
      boundary = { at: last.fileCreatedAt, strict: fresh.length === 0 && items.length >= pageSize }
    }
    if (!hasMore || !last) exhausted = true

    const { groups, rest: nextRest } = cutCompleteGroups(
      [...rest, ...fresh.filter(wanted)],
      !exhausted,
      !settings.rerate
    )
    rest = nextRest
    if (groups.length > 0) setCards([...cards.value, ...groups.map((assets) => ({
        assets,
        shown: 0,
        rejected: assets.filter((asset) => rejected.has(asset.id)).map((asset) => asset.id),
      }))])
  }

  function fill(): Promise<void> {
    if (filling) return filling
    const gen = generation
    const run = (async () => {
      while (gen === generation && cards.value.length < LOW_WATER) {
        if (exhausted) {
          if (cards.value.length > 0) break
          if (skipped.count === 0) {
            done.value = true
            break
          }
          // Everything else is rated: start over, and skipped photos come back
          skipped.clear()
          resetPass()
        }
        await fetchPage(gen)
      }
    })()
      .catch((e: unknown) => {
        if (gen !== generation) return
        console.error('[Queue] Failed to load photos:', e)
        error.value = e instanceof Error ? e.message : 'Failed to load photos'
      })
      .finally(() => {
        if (filling === run) filling = null
      })
    filling = run
    return run
  }

  async function start(): Promise<void> {
    generation++
    filling = null
    resetPass()
    setCards([])
    history.value = []
    error.value = null
    done.value = false
    loading.value = true
    try {
      await fill()
    } finally {
      loading.value = false
    }
  }

  // Writes run one after another, so an undo always lands after the rating it reverts
  function enqueueWrites(planned: AssetWrites, onFailure: (e: unknown) => void) {
    const { ratings, reject, unreject } = planned
    if (ratings.length === 0 && reject.length === 0 && unreject.length === 0) return
    writes = writes.then(async () => {
      try {
        for (const body of ratings) {
          await apiRequest('/assets', { method: 'PUT', body: JSON.stringify(body) })
        }
        const tagId = await rejectTag()
        if (reject.length > 0) {
          await apiRequest(`/tags/${tagId}/assets`, { method: 'PUT', body: JSON.stringify({ ids: reject }) })
        }
        if (unreject.length > 0) {
          await apiRequest(`/tags/${tagId}/assets`, { method: 'DELETE', body: JSON.stringify({ ids: unreject }) })
        }
      } catch (e) {
        console.error('[Queue] Failed to save rating:', e)
        onFailure(e)
      }
    })
  }

  function removeAction(action: Action) {
    history.value = history.value.filter((item) => item !== action)
  }

  function showAgain(target: QueueCard) {
    if (cards.value[0] !== target) setCards([target, ...cards.value.filter((item) => item !== target)])
  }

  async function rate(rating: Rating): Promise<void> {
    const current = cards.value[0]
    if (!current) return
    const target = current.assets[current.shown]
    const mates = current.assets.filter((_, index) => index !== current.shown)
    const changes = planRating(rated(target), mates.map(rated), rating)
    const action: Action = { kind: 'rate', card: current, changes, rating }

    setCards(cards.value.slice(1))
    history.value = [...history.value, action]
    ui.countRating(rating, 1)
    ui.toast(ratingLabel(rating), rating === -1 ? 'info' : 'success', 1000)

    enqueueWrites(writesFor(changes), (e) => {
      removeAction(action)
      ui.countRating(rating, -1)
      showAgain(current)
      ui.toast(`Could not save the rating: ${e instanceof Error ? e.message : 'unknown error'}`, 'error', 4000)
    })
    void fill()
  }

  function skip(): void {
    const current = cards.value[0]
    if (!current) return
    setCards(cards.value.slice(1))
    skipped.add(current.assets.map((asset) => asset.id))
    history.value = [...history.value, { kind: 'skip', card: current }]
    void fill()
  }

  async function undo(): Promise<void> {
    const action = history.value[history.value.length - 1]
    if (!action) {
      ui.toast('Nothing to undo', 'info', 1500)
      return
    }
    removeAction(action)
    done.value = false
    showAgain(action.card)

    if (action.kind === 'skip') {
      skipped.remove(action.card.assets.map((asset) => asset.id))
      return
    }
    ui.countRating(action.rating, -1)
    ui.toast('Rating undone', 'info', 1200)
    enqueueWrites(undoWrites(action.changes), (e) => {
      history.value = [...history.value, action]
      ui.countRating(action.rating, 1)
      setCards(cards.value.filter((item) => item !== action.card))
      ui.toast(`Could not undo: ${e instanceof Error ? e.message : 'unknown error'}`, 'error', 4000)
    })
  }

  // Show another photo of the burst on the card; the next rating applies to it
  function showMember(index: number): void {
    const current = cards.value[0]
    if (!current || index < 0 || index >= current.assets.length) return
    setCards([{ ...current, shown: index }, ...cards.value.slice(1)])
  }

  // Resolves once every write and page load started so far has finished
  async function flush(): Promise<void> {
    for (;;) {
      const pendingWrites = writes
      const pendingFill = filling
      await pendingWrites
      if (pendingFill) await pendingFill
      if (pendingWrites === writes && filling === null) return
    }
  }

  return { card, upcoming, shownAsset, canUndo, error, loading, done, start, rate, skip, undo, showMember, flush }
}
