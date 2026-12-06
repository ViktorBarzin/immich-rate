<script setup lang="ts">
import { useImmich } from '@/composables/useImmich'
import type { QueueCard } from '@/composables/useRateQueue'
import AuthImage from '@/components/AuthImage.vue'
import BottomSheet from '@/components/BottomSheet.vue'

defineProps<{
  open: boolean
  card: QueueCard | null
}>()

const emit = defineEmits<{
  close: []
  select: [number]
}>()

const { getAssetThumbnailUrl } = useImmich()

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}
</script>

<template>
  <BottomSheet
    :open="open && !!card"
    :title="card ? `Burst of ${card.assets.length} photos` : 'Burst'"
    subtitle="Pick the best one, then drag to rate it. The other unrated photos get rejected."
    size="lg"
    tall
    @close="emit('close')"
  >
    <div v-if="card" class="grid grid-cols-2 gap-2 pb-2 pt-1 sm:grid-cols-3" data-testid="burst-grid">
      <button
        v-for="(asset, index) in card.assets"
        :key="asset.id"
        type="button"
        class="relative aspect-square overflow-hidden rounded-xl bg-field ring-offset-2 ring-offset-raised transition"
        :class="index === card.shown ? 'ring-4 ring-favorite' : 'ring-1 ring-line'"
        :aria-label="`Photo ${index + 1} of ${card.assets.length}, ${timeOf(asset.fileCreatedAt)}`"
        :aria-pressed="index === card.shown"
        @click="emit('select', index)"
      >
        <AuthImage
          :src="getAssetThumbnailUrl(asset.id, 'thumbnail')"
          :alt="asset.originalFileName"
          class="h-full w-full object-cover"
        />
        <span class="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-xs font-medium text-white">
          {{ index + 1 }} · {{ timeOf(asset.fileCreatedAt) }}
        </span>
      </button>
    </div>
  </BottomSheet>
</template>
