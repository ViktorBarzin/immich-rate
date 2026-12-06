import { lockAxis, ratingForOffset, resolveGesture } from '@/lib/gesture'

// 400 px wide card: dead zone 32 px, one star every 44 px
const W = 400

describe('ratingForOffset', () => {
  it('does nothing inside the centre dead zone', () => {
    expect(ratingForOffset(0, W)).toBeNull()
    expect(ratingForOffset(31, W)).toBeNull()
    expect(ratingForOffset(-31, W)).toBeNull()
  })

  it('rejects anywhere left of the dead zone', () => {
    expect(ratingForOffset(-32, W)).toBe(-1)
    expect(ratingForOffset(-1000, W)).toBe(-1)
  })

  it('snaps right of the dead zone to 1-5 stars in equal steps', () => {
    expect(ratingForOffset(32, W)).toBe(1)
    expect(ratingForOffset(75, W)).toBe(1)
    expect(ratingForOffset(76, W)).toBe(2)
    expect(ratingForOffset(120, W)).toBe(3)
    expect(ratingForOffset(164, W)).toBe(4)
    expect(ratingForOffset(207, W)).toBe(4)
    expect(ratingForOffset(208, W)).toBe(5)
    expect(ratingForOffset(1000, W)).toBe(5)
  })

  it('reaches 5 stars within the reach of a thumb on a phone-sized card', () => {
    // iPhone card is about 358 px wide
    expect(ratingForOffset(190, 358)).toBe(5)
    expect(ratingForOffset(20, 358)).toBeNull()
  })

  it('keeps the dead zone usable on very narrow cards', () => {
    expect(ratingForOffset(23, 100)).toBeNull()
    expect(ratingForOffset(24, 100)).toBe(1)
  })
})

describe('lockAxis', () => {
  it('stays unlocked while the pointer barely moves', () => {
    expect(lockAxis(3, 4)).toBeNull()
  })
  it('locks to the dominant direction', () => {
    expect(lockAxis(12, 5)).toBe('x')
    expect(lockAxis(-12, 5)).toBe('x')
    expect(lockAxis(4, 15)).toBe('y')
  })
})

describe('resolveGesture', () => {
  it('is a tap when the pointer never left the slop circle', () => {
    expect(resolveGesture({ axis: null, dx: 2, dy: 1, width: W, durationMs: 120 })).toEqual({ kind: 'tap' })
  })

  it('rates a horizontal drag', () => {
    expect(resolveGesture({ axis: 'x', dx: 170, dy: 10, width: W, durationMs: 400 })).toEqual({ kind: 'rate', rating: 4 })
    expect(resolveGesture({ axis: 'x', dx: -90, dy: 0, width: W, durationMs: 400 })).toEqual({ kind: 'rate', rating: -1 })
  })

  it('does nothing when a horizontal drag is released near the centre', () => {
    expect(resolveGesture({ axis: 'x', dx: 20, dy: 0, width: W, durationMs: 400 })).toEqual({ kind: 'none' })
  })

  it('skips on a long or fast downward drag', () => {
    expect(resolveGesture({ axis: 'y', dx: 0, dy: 90, width: W, durationMs: 600 })).toEqual({ kind: 'skip' })
    expect(resolveGesture({ axis: 'y', dx: 0, dy: 40, width: W, durationMs: 60 })).toEqual({ kind: 'skip' })
  })

  it('ignores short slow downward drags and upward drags', () => {
    expect(resolveGesture({ axis: 'y', dx: 0, dy: 40, width: W, durationMs: 600 })).toEqual({ kind: 'none' })
    expect(resolveGesture({ axis: 'y', dx: 0, dy: -200, width: W, durationMs: 100 })).toEqual({ kind: 'none' })
  })
})
