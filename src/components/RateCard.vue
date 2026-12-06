<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRateGesture } from '@/composables/useRateGesture'
import { useImmich } from '@/composables/useImmich'
import { useAuthStore } from '@/stores/auth'
import { ratingStateOf } from '@/lib/actions'
import { RATINGS, ratingLabel } from '@/lib/rating'
import type { Rating } from '@/lib/rating'
import type { Gesture } from '@/lib/gesture'
import type { KeySlider } from '@/lib/keys'
import type { QueueCard } from '@/composables/useRateQueue'
import AuthImage from '@/components/AuthImage.vue'
import StarRow from '@/components/StarRow.vue'

const props = defineProps<{
  card: QueueCard
  // Re-rate mode: show the photo's current stars
  showRating: boolean
  // The slider that the arrow keys move (computer keyboard)
  keySlider: KeySlider
  // Arrow presses so far, restarts the countdown bar
  keySliderMoves: number
  // Pause after the last arrow before the value saves
  keySliderDelayMs: number
}>()

const emit = defineEmits<{
  rate: [Rating]
  skip: []
  tap: []
}>()

const authStore = useAuthStore()
const { getAssetThumbnailUrl } = useImmich()
const cardRef = ref<HTMLElement | null>(null)

const asset = computed(() => props.card.assets[props.card.shown])
const burstSize = computed(() => props.card.assets.length)
const currentRating = computed(() => ratingStateOf(asset.value, props.card.rejected.includes(asset.value.id)))

function onGesture(gesture: Gesture) {
  if (gesture.kind === 'rate') emit('rate', gesture.rating)
  else if (gesture.kind === 'skip') emit('skip')
  else if (gesture.kind === 'tap') emit('tap')
}

const { dx, dy, axis, active, preview: dragPreview } = useRateGesture(cardRef, onGesture)

// The scale shows while dragging sideways, or while the arrow keys have the slider open
const dragging = computed(() => active.value && axis.value === 'x')
const showScale = computed(() => dragging.value || props.keySlider.open)
const preview = computed(() => (dragging.value ? dragPreview.value : props.keySlider.value))

const cardStyle = computed(() => {
  if (!active.value || axis.value === null) {
    return { transform: 'translate3d(0, 0, 0)', transition: 'transform 0.25s ease-out' }
  }
  const x = axis.value === 'x' ? dx.value * 0.35 : 0
  const y = axis.value === 'y' ? Math.max(0, dy.value) * 0.6 : 0
  return { transform: `translate3d(${x}px, ${y}px, 0)`, transition: 'none' }
})

const skipOpacity = computed(() => (axis.value === 'y' && dy.value > 0 ? Math.min(dy.value / 80, 1) : 0))

const assetPageUrl = computed(() => {
  if (!authStore.immichBaseUrl) return ''
  try {
    const base = authStore.immichBaseUrl.endsWith('/') ? authStore.immichBaseUrl : `${authStore.immichBaseUrl}/`
    return new URL(`photos/${encodeURIComponent(asset.value.id)}`, base).toString()
  } catch {
    return ''
  }
})

const takenAt = computed(() => {
  const date = new Date(asset.value.fileCreatedAt)
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: burstSize.value > 1 ? '2-digit' : undefined,
  })
})

function slotLabel(rating: Rating): string {
  return rating === -1 ? '✕' : String(rating)
}
</script>

<template>
  <div class="relative flex h-full w-full flex-col overflow-hidden rounded-3xl bg-surface shadow-xl shadow-black/10 ring-1 ring-line dark:shadow-none">
    <!-- Drag surface: the photo. touch-none keeps Safari from scrolling or zooming during a drag. -->
    <div
      ref="cardRef"
      data-testid="rate-surface"
      class="relative min-h-0 flex-1 touch-none select-none"
      :style="cardStyle"
    >
      <AuthImage
        :key="asset.id"
        :src="getAssetThumbnailUrl(asset.id, 'preview')"
        :alt="asset.originalFileName"
        class="absolute inset-0 h-full w-full object-contain"
      />

      <!-- Burst badge -->
      <div
        v-if="burstSize > 1"
        class="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-sm font-semibold text-white backdrop-blur"
        data-testid="burst-badge"
      >
        <svg class="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="7" y="7" width="13" height="13" rx="2" stroke-width="2" />
          <path stroke-linecap="round" stroke-width="2" d="M4 16V6a2 2 0 012-2h10" />
        </svg>
        {{ card.shown + 1 }}/{{ burstSize }}
      </div>

      <!-- Current stars (re-rate) -->
      <div
        v-if="showRating"
        class="pointer-events-none absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-sm font-semibold text-white backdrop-blur"
        data-testid="current-rating"
      >
        <template v-if="currentRating.rating === -1">Rejected</template>
        <StarRow v-else-if="currentRating.rating !== null" :value="currentRating.rating" class="text-favorite" />
        <template v-else-if="currentRating.isFavorite">Favourite</template>
        <template v-else>Unrated</template>
      </div>
    </div>

    <!-- Rating scale and live label while dragging sideways -->
    <div
      v-if="showScale"
      class="pointer-events-none absolute inset-x-3 top-3 flex justify-center gap-1.5"
      aria-hidden="true"
    >
      <span
        v-for="rating in RATINGS"
        :key="rating"
        class="flex h-9 min-w-9 items-center justify-center rounded-full px-2 text-sm font-bold transition-colors"
        :class="preview === rating
          ? rating === -1 ? 'bg-delete text-white' : 'bg-favorite text-white'
          : 'bg-black/50 text-white/80'"
      >
        {{ slotLabel(rating) }}
      </span>
    </div>
    <div
      v-if="showScale"
      class="pointer-events-none absolute inset-0 flex items-center justify-center"
      role="status"
      data-testid="drag-label"
    >
      <div
        v-if="preview !== null"
        class="flex flex-col items-center gap-1 rounded-3xl px-6 py-3 text-white shadow-xl"
        :class="preview === -1 ? 'bg-delete' : 'bg-favorite'"
      >
        <StarRow v-if="preview !== -1" :value="preview" :max="5" class="text-2xl" />
        <span class="text-2xl font-black tracking-wide">{{ ratingLabel(preview) }}</span>
        <span v-if="!dragging" class="text-sm font-medium opacity-90">Saving… Esc to cancel</span>
        <!-- Countdown to the save; restarts on each arrow press -->
        <span v-if="!dragging" class="mt-1 h-1 w-full overflow-hidden rounded-full bg-white/30">
          <span
            :key="keySliderMoves"
            class="key-countdown block h-full rounded-full bg-white"
            :style="{ animationDuration: `${keySliderDelayMs}ms` }"
          />
        </span>
      </div>
      <div v-else class="rounded-full bg-black/60 px-4 py-2 text-sm font-medium text-white">
        {{ dragging ? 'Release to cancel' : '← again rejects · stars →' }}
      </div>
    </div>

    <!-- Skip label while dragging down -->
    <div
      v-if="skipOpacity > 0"
      class="pointer-events-none absolute inset-0 flex items-center justify-center"
      :style="{ opacity: skipOpacity }"
      data-testid="skip-label"
    >
      <div class="flex items-center gap-2 rounded-3xl bg-fg px-6 py-3 text-2xl font-black text-app shadow-xl">
        <svg class="size-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 14l-7 7-7-7M12 21V3" />
        </svg>
        Skip
      </div>
    </div>

    <!-- Photo info -->
    <div class="flex shrink-0 items-center gap-3 border-t border-line px-4 py-2.5">
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium">{{ takenAt }}</p>
        <p class="truncate text-xs text-muted">{{ asset.originalFileName }}</p>
      </div>
      <a
        v-if="assetPageUrl"
        :href="assetPageUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-field text-fg transition-colors hover:bg-field-strong"
        aria-label="Open in Immich"
        title="Open in Immich"
        draggable="false"
      >
        <svg class="size-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 17L17 7M10 7h7v7" />
        </svg>
      </a>
    </div>
  </div>
</template>

<style scoped>
.key-countdown {
  animation-name: key-countdown;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

@keyframes key-countdown {
  from {
    width: 100%;
  }
  to {
    width: 0%;
  }
}
</style>
