import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

// Photos flicked down (skipped): they stay unrated in Immich and come back once the queue wraps
const STORAGE_PREFIX = 'immich-swipe-skipped'

export const useSkippedStore = defineStore('skipped', () => {
  const authStore = useAuthStore()
  const ids = ref<Set<string>>(new Set())

  const storageKey = computed(() => {
    const server = authStore.serverUrl || 'unknown-server'
    const user = authStore.currentUserName || 'default-user'
    return `${STORAGE_PREFIX}:${server}:${user}`
  })

  function load() {
    ids.value = new Set()
    const raw = localStorage.getItem(storageKey.value)
    if (!raw) return
    try {
      const parsed: unknown = JSON.parse(raw)
      if (Array.isArray(parsed)) {
        ids.value = new Set(parsed.filter((id): id is string => typeof id === 'string'))
      }
    } catch (e) {
      console.error('Failed to parse skipped photos from localStorage', e)
    }
  }

  function persist() {
    localStorage.setItem(storageKey.value, JSON.stringify(Array.from(ids.value)))
  }

  function has(id: string): boolean {
    return ids.value.has(id)
  }

  function add(list: string[]) {
    for (const id of list) ids.value.add(id)
    persist()
  }

  function remove(list: string[]) {
    for (const id of list) ids.value.delete(id)
    persist()
  }

  function clear() {
    ids.value = new Set()
    persist()
  }

  const count = computed(() => ids.value.size)

  watch(storageKey, () => load(), { immediate: true })

  return { has, add, remove, clear, count }
})
