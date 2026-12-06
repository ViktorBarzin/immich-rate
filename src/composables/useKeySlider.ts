import { onScopeDispose, ref } from 'vue'
import { CLOSED_SLIDER } from '@/lib/keys'
import type { KeySlider } from '@/lib/keys'
import type { Rating } from '@/lib/rating'

// Pause after the last arrow key before the slider value is saved, like letting go of a drag.
// Long enough to press the arrow five times in a row.
export const SLIDER_SAVE_DELAY_MS = 800

// The slider the arrow keys move. It saves its value by itself once the arrows stop; a value in
// the centre saves nothing.
export function useKeySlider(onSave: (rating: Rating) => void) {
  const slider = ref<KeySlider>(CLOSED_SLIDER)
  // Number of arrow presses, so the countdown bar can restart on each one
  const moves = ref(0)
  let timer: ReturnType<typeof setTimeout> | null = null

  function clearTimer() {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }

  function close() {
    clearTimer()
    slider.value = CLOSED_SLIDER
  }

  function move(next: KeySlider) {
    clearTimer()
    slider.value = next
    moves.value += 1
    timer = setTimeout(() => {
      const value = slider.value.value
      close()
      if (value !== null) onSave(value)
    }, SLIDER_SAVE_DELAY_MS)
  }

  onScopeDispose(clearTimer)

  return { slider, moves, move, close }
}
