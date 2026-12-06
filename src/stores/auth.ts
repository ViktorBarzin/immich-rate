import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { ImmichConfig } from '@/types/immich'

const STORAGE_KEY = 'immich-swipe-config'

function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '')
}

// Immich URL that the Docker image announces in /config.js (IMMICH_PUBLIC_URL). With it the
// sign-in form only asks for an API key.
function readConfiguredServerUrl(): string {
  const value = window.__IMMICH_SWIPE__?.serverUrl
  return typeof value === 'string' && /^https?:\/\/\S+$/i.test(value.trim()) ? normalizeServerUrl(value) : ''
}

export const useAuthStore = defineStore('auth', () => {
  const serverUrl = ref<string>('')
  const apiKey = ref<string>('')
  const currentUserName = ref<string>('')
  const hasStoredConfig = ref<boolean>(false)
  // Docker image with IMMICH_URL: the Immich API is reachable on this app's own origin
  const useBuiltInProxy = window.__IMMICH_SWIPE__?.proxy === true
  const configuredServerUrl = readConfiguredServerUrl()
  // The proxy adds the API key of the signed-in person; only possible with the built-in proxy
  const serverKey = useBuiltInProxy && window.__IMMICH_SWIPE__?.serverKey === true

  function readStoredConfig(): ImmichConfig | null {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return null
    try {
      const config: Partial<ImmichConfig> = JSON.parse(stored)
      return {
        serverUrl: typeof config.serverUrl === 'string' ? config.serverUrl : '',
        apiKey: typeof config.apiKey === 'string' ? config.apiKey : '',
        userName: typeof config.userName === 'string' ? config.userName : '',
      }
    } catch {
      console.error('Failed to parse stored config')
      return null
    }
  }

  function loadConfig() {
    const config = readStoredConfig()
    if (serverKey) {
      serverUrl.value = configuredServerUrl || window.location.origin
      apiKey.value = ''
      currentUserName.value = config?.userName || ''
      hasStoredConfig.value = true
    } else if (config && config.serverUrl && config.apiKey) {
      serverUrl.value = config.serverUrl
      apiKey.value = config.apiKey
      currentUserName.value = config.userName || ''
      hasStoredConfig.value = true
    } else {
      serverUrl.value = ''
      apiKey.value = ''
      currentUserName.value = ''
      hasStoredConfig.value = false
    }
  }

  function saveConfig() {
    const config: ImmichConfig = {
      serverUrl: serverUrl.value,
      apiKey: apiKey.value,
      userName: currentUserName.value,
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
    hasStoredConfig.value = true
  }

  function setConfig(url: string, key: string, userName: string = '') {
    serverUrl.value = normalizeServerUrl(url)
    apiKey.value = key
    currentUserName.value = userName
    saveConfig()
  }

  function setUserName(userName: string) {
    currentUserName.value = userName
    saveConfig()
  }

  function clearConfig() {
    serverUrl.value = ''
    apiKey.value = ''
    currentUserName.value = ''
    localStorage.removeItem(STORAGE_KEY)
    hasStoredConfig.value = false
  }

  function getStoredConfig(): ImmichConfig | null {
    return readStoredConfig()
  }

  const isLoggedIn = computed(() => serverUrl.value.length > 0 && (serverKey || apiKey.value.length > 0))

  // Immich server base URL without /api suffix
  const immichBaseUrl = computed(() => {
    if (!serverUrl.value) return ''
    return serverUrl.value.replace(/\/api\/?$/, '')
  })

  // Base URL for Immich API calls (always ends with /api). With the built-in proxy the browser
  // stays on its own origin (no CORS); the server URL is then only used for "Open in Immich".
  const apiBaseUrl = computed(() => {
    if (!serverUrl.value) return ''
    if (useBuiltInProxy) {
      return new URL(`${import.meta.env.BASE_URL}api`, window.location.origin).toString()
    }
    return `${immichBaseUrl.value}/api`
  })

  loadConfig()

  return {
    serverUrl,
    apiKey,
    currentUserName,
    isLoggedIn,
    hasStoredConfig,
    immichBaseUrl,
    apiBaseUrl,
    useBuiltInProxy,
    serverKey,
    configuredServerUrl,
    setConfig,
    setUserName,
    clearConfig,
    loadConfig,
    getStoredConfig,
  }
})
