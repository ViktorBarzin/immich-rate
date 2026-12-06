import type { ImmichAsset, RatingWrite } from '@/types/immich'
import type { Rating, RatingState } from '@/lib/rating'

export interface RatedAsset {
  id: string
  state: RatingState
}

// One photo an action changes, with what to write and what undo writes back
export interface AssetChange {
  id: string
  before: RatingState
  after: RatingState
}

export function ratingStateOf(asset: ImmichAsset): RatingState {
  const rating = asset.exifInfo?.rating
  return {
    rating: typeof rating === 'number' && rating !== 0 ? rating : null,
    isFavorite: asset.isFavorite,
  }
}

// A favourite counts as 5 stars, so only a photo with neither is unrated
export function isUnrated(state: RatingState): boolean {
  return state.rating === null && !state.isFavorite
}

function sameState(a: RatingState, b: RatingState): boolean {
  return a.rating === b.rating && a.isFavorite === b.isFavorite
}

// Rating the shown photo of a card: it gets the value (favourite exactly at 5 stars), and every
// unrated burst-mate is rejected. Photos that already hold their new value are left out.
export function planRating(target: RatedAsset, mates: RatedAsset[], rating: Rating): AssetChange[] {
  const changes: AssetChange[] = [
    { id: target.id, before: target.state, after: { rating, isFavorite: rating === 5 } },
  ]
  for (const mate of mates) {
    if (!isUnrated(mate.state)) continue
    changes.push({ id: mate.id, before: mate.state, after: { rating: -1, isFavorite: false } })
  }
  return changes.filter((change) => !sameState(change.before, change.after))
}

function batch(changes: AssetChange[], side: 'before' | 'after'): RatingWrite[] {
  const writes: RatingWrite[] = []
  for (const change of changes) {
    const state = change[side]
    const write = writes.find((item) => item.rating === state.rating && item.isFavorite === state.isFavorite)
    if (write) write.ids.push(change.id)
    else writes.push({ ids: [change.id], rating: state.rating, isFavorite: state.isFavorite })
  }
  return writes
}

// PUT /assets bodies that apply an action
export function writesFor(changes: AssetChange[]): RatingWrite[] {
  return batch(changes, 'after')
}

// PUT /assets bodies that restore every photo the action changed
export function undoWrites(changes: AssetChange[]): RatingWrite[] {
  return batch(changes, 'before')
}
