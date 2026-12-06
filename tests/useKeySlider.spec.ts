import { effectScope } from 'vue'
import { vi } from 'vitest'
import { SLIDER_SAVE_DELAY_MS, useKeySlider } from '@/composables/useKeySlider'
import type { Rating } from '@/lib/rating'

function setup() {
  const saved: Rating[] = []
  const scope = effectScope()
  const slider = scope.run(() => useKeySlider((rating) => saved.push(rating)))
  if (!slider) throw new Error('no slider')
  return { saved, scope, ...slider }
}

describe('useKeySlider', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('saves the value once the arrows stop, with no Enter', () => {
    const { saved, slider, move } = setup()
    move({ open: true, value: 1 })
    vi.advanceTimersByTime(SLIDER_SAVE_DELAY_MS - 1)
    move({ open: true, value: 2 })
    vi.advanceTimersByTime(SLIDER_SAVE_DELAY_MS - 1)
    expect(saved).toEqual([])
    vi.advanceTimersByTime(1)
    expect(saved).toEqual([2])
    expect(slider.value.open).toBe(false)
  })

  it('saves nothing when the slider stops in the centre', () => {
    const { saved, slider, move } = setup()
    move({ open: true, value: null })
    vi.advanceTimersByTime(SLIDER_SAVE_DELAY_MS)
    expect(saved).toEqual([])
    expect(slider.value.open).toBe(false)
  })

  it('saves nothing after close (Esc, a rating key, a new photo)', () => {
    const { saved, slider, move, close } = setup()
    move({ open: true, value: 4 })
    close()
    vi.advanceTimersByTime(SLIDER_SAVE_DELAY_MS)
    expect(saved).toEqual([])
    expect(slider.value.open).toBe(false)
  })

  it('saves nothing after the page goes away', () => {
    const { saved, scope, move } = setup()
    move({ open: true, value: 3 })
    scope.stop()
    vi.advanceTimersByTime(SLIDER_SAVE_DELAY_MS)
    expect(saved).toEqual([])
  })

  it('counts moves, so the countdown bar restarts on each arrow', () => {
    const { moves, move } = setup()
    move({ open: true, value: 1 })
    move({ open: true, value: 2 })
    expect(moves.value).toBe(2)
  })
})
