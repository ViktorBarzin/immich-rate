import type { Rating } from '@/lib/rating'

// Keyboard rating on a computer. The right arrow moves the same slider a drag moves, one star per
// press; the left arrow takes a star back, or rejects at once when no stars are showing. Number
// keys and R save at once.

// The slider the arrow keys move. value null is the centre, where saving does nothing.
export interface KeySlider {
  open: boolean
  value: Rating | null
}

export const CLOSED_SLIDER: KeySlider = { open: false, value: null }

// Slider positions from left to right, as on the drag scale
const POSITIONS: readonly (Rating | null)[] = [-1, null, 1, 2, 3, 4, 5]

export type KeyAction =
  | { kind: 'rate'; rating: Rating }
  | { kind: 'skip' }
  | { kind: 'burst' }
  | { kind: 'undo' }
  | { kind: 'slide'; slider: KeySlider }
  | { kind: 'cancel' }
  | { kind: 'none' }

export interface KeyPress {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

function slide(slider: KeySlider, step: 1 | -1): KeySlider {
  const from = POSITIONS.indexOf(slider.open ? slider.value : null)
  const to = Math.min(POSITIONS.length - 1, Math.max(0, from + step))
  return { open: true, value: POSITIONS[to] }
}

export function keyAction(press: KeyPress, slider: KeySlider): KeyAction {
  const key = press.key.toLowerCase()
  if (key === 'u' || ((press.ctrlKey || press.metaKey) && key === 'z')) return { kind: 'undo' }
  if (press.ctrlKey || press.metaKey || press.altKey) return { kind: 'none' }

  if (/^[1-5]$/.test(key)) return { kind: 'rate', rating: Number(key) as Rating }
  if (key === 'r' || key === 'backspace') return { kind: 'rate', rating: -1 }
  if (key === 'arrowdown') return { kind: 'skip' }
  if (key === 'b') return { kind: 'burst' }
  if (key === 'arrowright') return { kind: 'slide', slider: slide(slider, 1) }
  if (key === 'arrowleft') {
    const starsShowing = slider.open && slider.value !== null && slider.value > 0
    return starsShowing ? { kind: 'slide', slider: slide(slider, -1) } : { kind: 'rate', rating: -1 }
  }

  if (!slider.open) return { kind: 'none' }
  if (key === 'enter' || key === ' ') {
    return slider.value === null ? { kind: 'cancel' } : { kind: 'rate', rating: slider.value }
  }
  if (key === 'escape') return { kind: 'cancel' }
  return { kind: 'none' }
}
