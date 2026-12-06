// A value a drag can store: -1 rejects, 1-5 are stars (Immich's own scale)
export type Rating = -1 | 1 | 2 | 3 | 4 | 5

export const RATINGS: readonly Rating[] = [-1, 1, 2, 3, 4, 5]

// What Immich holds for one photo. Rating null means unrated.
export interface RatingState {
  rating: number | null
  isFavorite: boolean
}

export function isRating(value: number): value is Rating {
  return (RATINGS as readonly number[]).includes(value)
}

export function ratingLabel(rating: Rating): string {
  if (rating === -1) return 'Reject'
  return rating === 1 ? '1 star' : `${rating} stars`
}
