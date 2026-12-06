import { planRating, ratingStateOf, undoWrites, writesFor } from '@/lib/actions'
import { makeAsset } from './helpers'

const unrated = (id: string) => ({ id, state: { rating: null, isFavorite: false } })

describe('planRating', () => {
  it('gives the shown photo the rating and turns favourite on only at 5', () => {
    expect(planRating(unrated('a'), [], 4)).toEqual([
      { id: 'a', before: { rating: null, isFavorite: false }, after: { rating: 4, isFavorite: false } },
    ])
    expect(planRating(unrated('a'), [], 5)[0].after).toEqual({ rating: 5, isFavorite: true })
    expect(planRating(unrated('a'), [], -1)[0].after).toEqual({ rating: -1, isFavorite: false })
  })

  it('turns favourite off when a 5-star favourite is re-rated lower', () => {
    const target = { id: 'a', state: { rating: 5, isFavorite: true } }
    expect(planRating(target, [], 3)).toEqual([
      { id: 'a', before: { rating: 5, isFavorite: true }, after: { rating: 3, isFavorite: false } },
    ])
  })

  it('rejects every unrated burst-mate', () => {
    expect(planRating(unrated('b'), [unrated('a'), unrated('c')], 5)).toEqual([
      { id: 'b', before: { rating: null, isFavorite: false }, after: { rating: 5, isFavorite: true } },
      { id: 'a', before: { rating: null, isFavorite: false }, after: { rating: -1, isFavorite: false } },
      { id: 'c', before: { rating: null, isFavorite: false }, after: { rating: -1, isFavorite: false } },
    ])
  })

  it('leaves burst-mates alone that already have a rating or are favourites', () => {
    const mates = [
      { id: 'rated', state: { rating: 2, isFavorite: false } },
      { id: 'fav', state: { rating: null, isFavorite: true } },
      unrated('plain'),
    ]
    expect(planRating(unrated('a'), mates, 3).map((change) => change.id)).toEqual(['a', 'plain'])
  })

  it('writes nothing for a photo that already has this value', () => {
    const target = { id: 'a', state: { rating: 3, isFavorite: false } }
    expect(planRating(target, [], 3)).toEqual([])
  })
})

describe('writesFor', () => {
  it('batches the changes into one PUT /assets body per value', () => {
    const changes = planRating(unrated('b'), [unrated('a'), unrated('c')], 4)
    expect(writesFor(changes)).toEqual([
      { ids: ['b'], rating: 4, isFavorite: false },
      { ids: ['a', 'c'], rating: -1, isFavorite: false },
    ])
  })

  it('undo restores the previous rating and favourite of every changed photo', () => {
    const changes = planRating({ id: 'b', state: { rating: 5, isFavorite: true } }, [unrated('a'), unrated('c')], 2)
    expect(undoWrites(changes)).toEqual([
      { ids: ['b'], rating: 5, isFavorite: true },
      { ids: ['a', 'c'], rating: null, isFavorite: false },
    ])
  })

  it('returns no writes for no changes', () => {
    expect(writesFor([])).toEqual([])
    expect(undoWrites([])).toEqual([])
  })
})

describe('ratingStateOf', () => {
  it('reads the rating from EXIF, treating a missing or zero rating as unrated', () => {
    expect(ratingStateOf(makeAsset('a', undefined, { exifInfo: { rating: 4 }, isFavorite: false }))).toEqual({
      rating: 4,
      isFavorite: false,
    })
    expect(ratingStateOf(makeAsset('a', undefined, { exifInfo: { rating: -1 } })).rating).toBe(-1)
    expect(ratingStateOf(makeAsset('a', undefined, { exifInfo: { rating: 0 } })).rating).toBeNull()
    expect(ratingStateOf(makeAsset('a', undefined, { exifInfo: undefined, isFavorite: true }))).toEqual({
      rating: null,
      isFavorite: true,
    })
  })
})
