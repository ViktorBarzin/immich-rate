import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { DEFAULT_QUEUE, parseQueueSettings } from '@/lib/search'
import type { QueueSettings } from '@/lib/search'

// Each device remembers its last queue (source and toggles), per server and user
const STORAGE_PREFIX = 'immich-swipe-preferences'

export const usePreferencesStore = defineStore('preferences', () => {
  const authStore = useAuthStore()
  const queue = ref<QueueSettings>({ ...DEFAULT_QUEUE })
  const initialized = ref(false)

  const storageKey = computed(() => {
    const server = authStore.serverUrl || 'unknown-server'
    const user = authStore.currentUserName || 'default-user'
    return `${STORAGE_PREFIX}:${server}:${user}`
  })

  function loadFromStorage() {
    initialized.value = false
    const raw = localStorage.getItem(storageKey.value)
    let stored: unknown
    try {
      stored = raw ? JSON.parse(raw) : undefined
    } catch (e) {
      console.error('Failed to parse preferences from localStorage', e)
    }
    const value = typeof stored === 'object' && stored !== null && 'queue' in stored ? stored.queue : undefined
    queue.value = parseQueueSettings(value)
    initialized.value = true
  }

  function persist() {
    if (!initialized.value) return
    localStorage.setItem(storageKey.value, JSON.stringify({ queue: queue.value }))
  }

  function setQueue(settings: QueueSettings) {
    queue.value = settings
  }

  function resetQueue() {
    queue.value = { ...DEFAULT_QUEUE }
  }

  watch(storageKey, () => loadFromStorage(), { immediate: true })
  watch([queue, storageKey], () => persist(), { deep: true })

  return { queue, setQueue, resetQueue }
})
