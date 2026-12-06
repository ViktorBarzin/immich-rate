import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { lockAxis, ratingForOffset, resolveGesture } from '@/lib/gesture'
import type { Axis, Gesture } from '@/lib/gesture'
import type { Rating } from '@/lib/rating'

// Pointer tracking for the rating card (touch, pen and mouse alike). While a finger is down it
// exposes the drag offset and the value a release would save; on release it reports the gesture.
export function useRateGesture(elementRef: Ref<HTMLElement | null>, onGesture: (gesture: Gesture) => void) {
  const dx = ref(0)
  const dy = ref(0)
  const axis = ref<Axis | null>(null)
  const active = ref(false)
  const preview = ref<Rating | null>(null)
  const width = ref(1)

  let pointerId: number | null = null
  let startX = 0
  let startY = 0
  let startTime = 0
  // A tap is reported from the click that follows it. Reported on pointerup, a sheet it opens
  // would sit under that click, and the click would close it again.
  let tapArmed = false

  function reset() {
    pointerId = null
    active.value = false
    axis.value = null
    dx.value = 0
    dy.value = 0
    preview.value = null
  }

  function onPointerDown(e: PointerEvent) {
    if (pointerId !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
    const element = elementRef.value
    if (!element) return
    tapArmed = false
    pointerId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    startTime = performance.now()
    width.value = element.getBoundingClientRect().width || 1
    active.value = true
    element.setPointerCapture?.(e.pointerId)
  }

  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    dx.value = e.clientX - startX
    dy.value = e.clientY - startY
    if (axis.value === null) axis.value = lockAxis(dx.value, dy.value)
    preview.value = axis.value === 'x' ? ratingForOffset(dx.value, width.value) : null
  }

  function onPointerUp(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    const gesture = resolveGesture({
      axis: axis.value,
      dx: e.clientX - startX,
      dy: e.clientY - startY,
      width: width.value,
      durationMs: performance.now() - startTime,
    })
    reset()
    if (gesture.kind === 'tap') tapArmed = true
    else onGesture(gesture)
  }

  function onClick() {
    if (!tapArmed) return
    tapArmed = false
    onGesture({ kind: 'tap' })
  }

  function onPointerCancel(e: PointerEvent) {
    if (e.pointerId === pointerId) reset()
  }

  let element: HTMLElement | null = null
  onMounted(() => {
    element = elementRef.value
    if (!element) return
    element.addEventListener('pointerdown', onPointerDown)
    element.addEventListener('pointermove', onPointerMove)
    element.addEventListener('pointerup', onPointerUp)
    element.addEventListener('pointercancel', onPointerCancel)
    element.addEventListener('click', onClick)
  })

  onBeforeUnmount(() => {
    if (!element) return
    element.removeEventListener('pointerdown', onPointerDown)
    element.removeEventListener('pointermove', onPointerMove)
    element.removeEventListener('pointerup', onPointerUp)
    element.removeEventListener('pointercancel', onPointerCancel)
    element.removeEventListener('click', onClick)
  })

  return { dx, dy, axis, active, preview, width }
}
