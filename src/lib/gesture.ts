import type { Rating } from '@/lib/rating'

// Movement (px) below which a press is still a tap and no direction is chosen
export const TAP_SLOP = 10
// A downward drag this long skips the photo, or a shorter one that is fast enough
export const SKIP_DISTANCE = 80
const FLICK_MIN_DISTANCE = 30
const FLICK_MIN_SPEED = 0.5 // px per ms

export type Axis = 'x' | 'y'

export type Gesture =
  | { kind: 'tap' }
  | { kind: 'rate'; rating: Rating }
  | { kind: 'skip' }
  | { kind: 'none' }

function deadZone(width: number): number {
  return Math.max(24, width * 0.08)
}

function starStep(width: number): number {
  return Math.max(28, width * 0.11)
}

// Horizontal drag distance -> value: left of the dead zone rejects, right of it snaps to 1-5
// stars in equal steps, inside it nothing happens.
export function ratingForOffset(dx: number, width: number): Rating | null {
  const dead = deadZone(width)
  if (dx <= -dead) return -1
  if (dx < dead) return null
  const stars = 1 + Math.floor((dx - dead) / starStep(width))
  return Math.min(5, stars) as Rating
}

// Drag distance where a value starts, for drawing the scale under the finger
export function offsetForRating(rating: Rating, width: number): number {
  if (rating === -1) return -deadZone(width)
  return deadZone(width) + (rating - 1) * starStep(width)
}

// The first clear movement decides: sideways rates, vertical skips
export function lockAxis(dx: number, dy: number): Axis | null {
  if (Math.hypot(dx, dy) < TAP_SLOP) return null
  return Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'
}

export function resolveGesture(input: {
  axis: Axis | null
  dx: number
  dy: number
  width: number
  durationMs: number
}): Gesture {
  const { axis, dx, dy, width, durationMs } = input
  if (axis === null) return { kind: 'tap' }
  if (axis === 'x') {
    const rating = ratingForOffset(dx, width)
    return rating === null ? { kind: 'none' } : { kind: 'rate', rating }
  }
  const fast = dy >= FLICK_MIN_DISTANCE && dy / Math.max(durationMs, 1) >= FLICK_MIN_SPEED
  return dy >= SKIP_DISTANCE || fast ? { kind: 'skip' } : { kind: 'none' }
}
