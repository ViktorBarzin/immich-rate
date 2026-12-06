import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/stores/auth'

export const useUiStore = defineStore('ui', () => {
  const authStore = useAuthStore()
  // Dark mode state - persisted to localStorage
  const isDarkMode = ref<boolean>(true)

  // Initialize from localStorage
  const storedTheme = localStorage.getItem('immich-swipe-theme')
  if (storedTheme !== null) {
    isDarkMode.value = storedTheme === 'dark'
  } else {
    // Default to system preference
    isDarkMode.value = window.matchMedia('(prefers-color-scheme: dark)').matches
  }

  // Theme lives on <html> so Tailwind's dark: variant and the color tokens follow the app toggle
  // (index.html applies it before the first paint to avoid a white flash)
  function applyTheme(dark: boolean) {
    document.documentElement.classList.toggle('dark', dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#ffffff')
  }
  applyTheme(isDarkMode.value)

  // Watch and persist changes
  watch(isDarkMode, (newValue) => {
    localStorage.setItem('immich-swipe-theme', newValue ? 'dark' : 'light')
    applyTheme(newValue)
  })

  function toggleDarkMode() {
    isDarkMode.value = !isDarkMode.value
  }

  // One-time "How it works" tutorial (#19), can be reopened from the settings
  const TUTORIAL_KEY = 'immich-swipe-tutorial-seen'
  const showTutorial = ref<boolean>(localStorage.getItem(TUTORIAL_KEY) !== '1')

  function openTutorial() {
    showTutorial.value = true
  }

  function closeTutorial() {
    showTutorial.value = false
    localStorage.setItem(TUTORIAL_KEY, '1')
  }

  // Loading state
  const isLoading = ref<boolean>(false)
  const loadingMessage = ref<string>('')

  function setLoading(loading: boolean, message: string = '') {
    isLoading.value = loading
    loadingMessage.value = message
  }

  // Toast notifications
  const toastMessage = ref<string>('')
  const toastType = ref<'success' | 'error' | 'info'>('info')
  const showToast = ref<boolean>(false)

  let toastTimer: ReturnType<typeof setTimeout> | undefined

  // A new toast replaces the one on screen and gets its full duration
  function toast(message: string, type: 'success' | 'error' | 'info' = 'info', duration: number = 3000) {
    toastMessage.value = message
    toastType.value = type
    showToast.value = true

    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => {
      showToast.value = false
    }, duration)
  }

  // Counters of this device (persisted per user/server): photos given stars, photos rejected
  const ratedCount = ref<number>(0)
  const rejectedCount = ref<number>(0)
  const statsInitialized = ref(false)
  const statsStorageKey = computed(() => {
    const server = authStore.serverUrl || 'unknown-server'
    const user = authStore.currentUserName || 'default-user'
    return `immich-swipe-stats:${server}:${user}`
  })

  function loadStats() {
    statsInitialized.value = false
    const raw = localStorage.getItem(statsStorageKey.value)
    if (!raw) {
      ratedCount.value = 0
      rejectedCount.value = 0
      statsInitialized.value = true
      return
    }

    try {
      const parsed = JSON.parse(raw) as { ratedCount?: number; rejectedCount?: number }
      const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
      ratedCount.value = count(parsed.ratedCount)
      rejectedCount.value = count(parsed.rejectedCount)
    } catch (e) {
      console.error('Failed to parse stats from localStorage', e)
      ratedCount.value = 0
      rejectedCount.value = 0
    } finally {
      statsInitialized.value = true
    }
  }

  function persistStats() {
    if (!statsInitialized.value) return
    localStorage.setItem(
      statsStorageKey.value,
      JSON.stringify({ ratedCount: ratedCount.value, rejectedCount: rejectedCount.value })
    )
  }

  watch(statsStorageKey, () => loadStats(), { immediate: true })
  watch([ratedCount, rejectedCount, statsStorageKey], () => persistStats())

  // +1 when a photo gets a value, -1 when undo takes it back
  function countRating(rating: number, delta: 1 | -1) {
    const counter = rating === -1 ? rejectedCount : ratedCount
    counter.value = Math.max(0, counter.value + delta)
  }

  function resetStats() {
    ratedCount.value = 0
    rejectedCount.value = 0
  }

  return {
    isDarkMode,
    toggleDarkMode,
    isLoading,
    loadingMessage,
    setLoading,
    toastMessage,
    toastType,
    showToast,
    toast,
    ratedCount,
    rejectedCount,
    countRating,
    resetStats,
    showTutorial,
    openTutorial,
    closeTutorial,
  }
})
