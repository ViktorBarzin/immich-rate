<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRateQueue } from '@/composables/useRateQueue'
import { useImmich } from '@/composables/useImmich'
import { usePreferencesStore } from '@/stores/preferences'
import type { Rating } from '@/lib/rating'
import { keyAction } from '@/lib/keys'
import { SLIDER_SAVE_DELAY_MS, useKeySlider } from '@/composables/useKeySlider'
import AppHeader from '@/components/AppHeader.vue'
import RateCard from '@/components/RateCard.vue'
import BurstSheet from '@/components/BurstSheet.vue'
import QueuePicker from '@/components/QueuePicker.vue'
import TutorialSheet from '@/components/TutorialSheet.vue'

const queue = useRateQueue()
const { card, upcoming, canUndo, error, loading, done } = queue
const preferences = usePreferencesStore()
const { getAssetThumbnailUrl, getAuthHeaders } = useImmich()

const showQueuePicker = ref(false)
const showBurst = ref(false)
// The slider that the arrow keys move; it saves by itself once the arrows stop
const { slider: keySlider, moves: keySliderMoves, move: moveKeySlider, close: closeKeySlider } = useKeySlider(rate)

function rate(rating: Rating) {
  showBurst.value = false
  closeKeySlider()
  queue.rate(rating)
}

function skip() {
  showBurst.value = false
  closeKeySlider()
  queue.skip()
}

function openBurst() {
  if (card.value && card.value.assets.length > 1) showBurst.value = true
}

function selectBurstMember(index: number) {
  queue.showMember(index)
  showBurst.value = false
}

function isTyping(): boolean {
  const active = document.activeElement
  return active instanceof HTMLElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)
}

// Computer keys (src/lib/keys.ts): ArrowRight moves the slider, which saves once the arrows stop
// (Enter or Space saves at once, Esc cancels); ArrowLeft takes a star back or rejects at once;
// 1-5 stars, R or Backspace reject, ArrowDown skip, B burst, U, Ctrl+Z or Cmd+Z undo
function handleKeydown(e: KeyboardEvent) {
  // Sheets (settings, queue, tutorial, burst) own the keyboard while open, not while closing
  if (document.querySelector('[role="dialog"]:not(.sheet-leave-active)') || isTyping()) return
  const action = keyAction(e, keySlider.value)
  if (action.kind === 'none') return
  if (action.kind === 'undo') {
    e.preventDefault()
    closeKeySlider()
    queue.undo()
    return
  }
  if (!card.value) return
  e.preventDefault()
  if (action.kind === 'rate') rate(action.rating)
  else if (action.kind === 'skip') skip()
  else if (action.kind === 'burst') openBurst()
  else if (action.kind === 'slide') moveKeySlider(action.slider)
  else closeKeySlider()
}

// A new photo starts with the slider closed
watch(
  () => card.value?.assets[card.value.shown]?.id,
  () => {
    closeKeySlider()
  }
)

// Fetch the next card's photo ahead of time; the browser cache serves it when it is shown
watch(upcoming, (next) => {
  const asset = next ? next.assets[next.shown] : null
  if (!asset) return
  fetch(getAssetThumbnailUrl(asset.id, 'preview'), { headers: getAuthHeaders() }).catch(() => {})
})

watch(
  () => preferences.queue,
  () => {
    showBurst.value = false
    queue.start()
  },
  { deep: true }
)

onMounted(() => {
  queue.start()
  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div class="viewport-fit flex flex-col bg-app pt-safe text-fg">
    <AppHeader @open-queue="showQueuePicker = true" />

    <main class="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-safe pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <!-- Error, or nothing left to rate -->
      <div v-if="!card && (error || done)" class="flex flex-1 flex-col items-center justify-center gap-5 px-2 text-center">
        <span class="flex size-14 items-center justify-center rounded-full bg-field text-2xl text-muted">
          {{ error ? '!' : '★' }}
        </span>
        <p class="max-w-md text-balance text-muted" data-testid="empty-state">
          {{ error ?? 'All photos in this queue are rated.' }}
        </p>
        <div class="flex gap-2">
          <button
            type="button"
            class="h-11 rounded-full bg-field px-5 font-medium transition hover:bg-field-strong active:scale-95"
            @click="showQueuePicker = true"
          >
            Change queue
          </button>
          <button
            v-if="error || canUndo"
            type="button"
            class="h-11 rounded-full bg-primary px-5 font-semibold text-primary-fg transition hover:opacity-90 active:scale-95"
            @click="error ? queue.start() : queue.undo()"
          >
            {{ error ? 'Try again' : 'Undo' }}
          </button>
        </div>
      </div>

      <template v-else>
        <div class="flex min-h-0 flex-1 items-center justify-center pt-1">
          <RateCard
            v-if="card"
            :card="card"
            :show-rating="preferences.queue.rerate"
            :key-slider="keySlider"
            :key-slider-moves="keySliderMoves"
            :key-slider-delay-ms="SLIDER_SAVE_DELAY_MS"
            @rate="rate"
            @skip="skip"
            @tap="openBurst"
          />
          <div v-else class="h-full w-full animate-pulse rounded-3xl bg-surface" :aria-busy="loading"></div>
        </div>

        <!-- Undo in the corner; a reminder of the gestures in the middle -->
        <div class="flex items-center gap-3 py-3">
          <button
            type="button"
            :disabled="!canUndo"
            class="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-raised text-fg shadow-lg shadow-black/5 ring-1 ring-line transition active:scale-90 disabled:opacity-35 dark:bg-surface dark:shadow-none"
            aria-label="Undo last action"
            :title="canUndo ? 'Undo (U, Ctrl+Z or Cmd+Z)' : 'Nothing to undo'"
            @click="queue.undo()"
          >
            <svg class="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 10h10a5 5 0 015 5v2M3 10l6 6M3 10l6-6" />
            </svg>
          </button>
          <p class="min-w-0 flex-1 text-center text-xs leading-snug text-muted">
            <span class="text-delete">← reject</span> · <span class="text-favorite">stars →</span> · ↓ skip
            <span v-if="card && card.assets.length > 1"> · tap for burst</span>
            <span class="hidden pointer-fine:inline"> · keys ← →, 1–5, R, ↓, Ctrl/Cmd+Z</span>
          </p>
          <button
            type="button"
            :disabled="!card"
            class="inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-raised text-fg shadow-lg shadow-black/5 ring-1 ring-line transition active:scale-90 disabled:opacity-35 dark:bg-surface dark:shadow-none"
            aria-label="Skip photo"
            title="Skip (↓)"
            @click="skip"
          >
            <svg class="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 14l-7 7-7-7M12 21V3" />
            </svg>
          </button>
        </div>
      </template>
    </main>

    <QueuePicker :open="showQueuePicker" @close="showQueuePicker = false" />
    <BurstSheet :open="showBurst" :card="card" @close="showBurst = false" @select="selectBurstMember" />
    <TutorialSheet />
  </div>
</template>
