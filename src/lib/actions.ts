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

// Immich 3.4 cannot keep a -1 rating: after every write it re-reads the photo's sidecar file
// and accepts only 1-5 there, so -1 turns back into unrated within a second. A reject is
// therefore this tag on the photo, with no rating. Tags survive that re-read, and Immich hides
// them until a person turns Tags on in Account Settings.
export const REJECT_TAG = 'Immich Rate/Rejected'

// `rejected`: the photo carries the reject tag
export function ratingStateOf(asset: ImmichAsset, rejected: boolean): RatingState {
  if (rejected) return { rating: -1, isFavorite: false }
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

// What one action writes to Immich: PUT /assets bodies, then the photos that get or lose the
// reject tag
export interface AssetWrites {
  ratings: RatingWrite[]
  reject: string[]
  unreject: string[]
}

// What PUT /assets stores for a state: a reject is no rating
function stored(state: RatingState): RatingState {
  return { rating: state.rating === -1 ? null : state.rating, isFavorite: state.isFavorite }
}

function plan(changes: AssetChange[], from: 'before' | 'after', to: 'before' | 'after'): AssetWrites {
  const writes: AssetWrites = { ratings: [], reject: [], unreject: [] }
  for (const change of changes) {
    const [old, next] = [change[from], change[to]]
    if (!sameState(stored(old), stored(next))) {
      const state = stored(next)
      const write = writes.ratings.find((item) => item.rating === state.rating && item.isFavorite === state.isFavorite)
      if (write) write.ids.push(change.id)
      else writes.ratings.push({ ids: [change.id], rating: state.rating, isFavorite: state.isFavorite })
    }
    if (next.rating === -1 && old.rating !== -1) writes.reject.push(change.id)
    if (old.rating === -1 && next.rating !== -1) writes.unreject.push(change.id)
  }
  return writes
}

// The writes that apply an action
export function writesFor(changes: AssetChange[]): AssetWrites {
  return plan(changes, 'before', 'after')
}

// The writes that restore every photo the action changed
export function undoWrites(changes: AssetChange[]): AssetWrites {
  return plan(changes, 'after', 'before')
}
