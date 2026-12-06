<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

// <img> for an Immich URL: Immich wants the API key as a header, so the image is fetched and
// shown from a blob URL
const props = defineProps<{
  src: string
  alt: string
}>()

const emit = defineEmits<{
  loaded: []
}>()

const authStore = useAuthStore()
const blobUrl = ref<string | null>(null)
const failed = ref(false)
let controller: AbortController | null = null

function release() {
  controller?.abort()
  controller = null
  if (blobUrl.value) URL.revokeObjectURL(blobUrl.value)
  blobUrl.value = null
}

async function load(src: string) {
  release()
  failed.value = false
  if (!src) return
  const current = new AbortController()
  controller = current
  try {
    const response = await fetch(src, { headers: authStore.apiKey ? { 'x-api-key': authStore.apiKey } : {}, signal: current.signal })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const blob = await response.blob()
    if (current.signal.aborted) return
    blobUrl.value = URL.createObjectURL(blob)
    emit('loaded')
  } catch (e) {
    if (current.signal.aborted) return
    console.error('Failed to load image:', e)
    failed.value = true
  }
}

watch(() => props.src, (src) => load(src), { immediate: true })
onBeforeUnmount(release)
</script>

<template>
  <img v-if="blobUrl" :src="blobUrl" :alt="alt" draggable="false" />
  <div v-else-if="failed" class="flex items-center justify-center text-xs text-muted" role="img" :aria-label="alt">
    Failed to load
  </div>
  <div v-else class="flex items-center justify-center" role="img" :aria-label="alt">
    <div class="size-6 animate-spin rounded-full border-[3px] border-fg/15 border-t-fg/60"></div>
  </div>
</template>

<style scoped>
img {
  -webkit-user-drag: none;
  -webkit-touch-callout: none;
  user-select: none;
}
</style>
