import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import type { ImmichAlbum, ImmichPerson, PeopleResponse } from '@/types/immich'

// Immich API client: requests with the API key, readable error messages, albums and people
export function useImmich() {
  const authStore = useAuthStore()
  const uiStore = useUiStore()
  const error = ref<string | null>(null)

  // fetch() only reports "Failed to fetch" / "NetworkError ..." / "Load failed"; name the likely cause
  function describeNetworkError(url: string): string {
    const target = new URL(url, window.location.href)
    if (window.location.protocol === 'https:' && target.protocol === 'http:') {
      return `The browser blocked the request to ${target.origin}: this page uses HTTPS, the Immich server URL uses HTTP. Use an https:// server URL.`
    }
    if (target.origin === window.location.origin) {
      return `Could not reach the built-in Immich proxy at ${target.origin}.`
    }
    return `Could not reach Immich at ${target.origin}. Check the server URL and that Immich (or its reverse proxy) allows CORS requests from ${window.location.origin}, or use the built-in proxy of the Docker image (see README).`
  }

  function describeHttpError(response: Response, errorText: string): string {
    try {
      const errorJson = JSON.parse(errorText)
      // Immich v2 validation errors use a message array, v3 adds an errors array
      let message = Array.isArray(errorJson.message) ? errorJson.message.join('; ') : errorJson.message
      if (Array.isArray(errorJson.errors) && errorJson.errors.length > 0) {
        const details = errorJson.errors
          .map((e: { path?: unknown; message?: string }) => {
            const path = Array.isArray(e.path) ? e.path.join('.') : e.path
            return path ? `${path}: ${e.message}` : e.message
          })
          .filter(Boolean)
          .join('; ')
        if (details) message = `${message || 'Validation failed'} (${details})`
      }
      if (message || errorJson.error) return message || errorJson.error
    } catch {
      // Not JSON, e.g. an HTML error page from a reverse proxy
    }

    if (authStore.useBuiltInProxy && [502, 503, 504].includes(response.status)) {
      return `The built-in proxy could not reach Immich (HTTP ${response.status}). Check the container logs; set IMMICH_URL if the container needs another address to reach Immich.`
    }
    if (response.status === 404) {
      return `API error: 404 - ${response.url || 'endpoint'} not found. Does the server URL point to Immich?`
    }
    const text = errorText.trim()
    const detail = text && !text.startsWith('<') && text.length <= 200 ? ` - ${text}` : ''
    return `API error: ${response.status}${response.statusText ? ` ${response.statusText}` : ''}${detail}`
  }

  // Generic Immich API request helper
  async function apiRequest<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    if (!authStore.immichBaseUrl) {
      throw new Error('Immich server URL is not configured')
    }

    const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`
    const url = `${authStore.apiBaseUrl}${normalizedEndpoint}`
    if (!/^https?:\/\//i.test(url)) {
      throw new Error(`Invalid Immich server URL "${authStore.serverUrl}": it must start with http:// or https://`)
    }
    const headers: HeadersInit = {
      ...getAuthHeaders(),
      'Accept': 'application/json',
      ...options.headers,
    }

    // Add Content-Type for non-GET requests with body
    if (options.body && typeof options.body === 'string') {
      (headers as Record<string, string>)['Content-Type'] = 'application/json'
    }

    let response: Response
    try {
      response = await fetch(url, {
        ...options,
        headers,
      })
    } catch (e) {
      console.error(`[Immich] ${options.method || 'GET'} ${url} failed:`, e)
      throw new Error(describeNetworkError(url))
    }

    if (!response.ok) {
      throw new Error(describeHttpError(response, await response.text()))
    }

    // Handle empty
    const text = await response.text()
    if (!text) return {} as T
    try {
      return JSON.parse(text)
    } catch {
      // Typically index.html of a web app, i.e. the server URL is not the Immich server
      throw new Error(`Unexpected response from ${url} (not JSON). Does the server URL point to Immich?`)
    }
  }

  // Test connection; remembers the user's name for the header
  async function testConnection(): Promise<boolean> {
    try {
      uiStore.setLoading(true, 'Testing connection...')
      const me = await apiRequest<{ name?: string }>('/users/me')
      if (typeof me.name === 'string' && me.name) authStore.setUserName(me.name)
      return true
    } catch (e) {
      console.error('[Immich] Connection test failed:', e)
      error.value = e instanceof Error ? e.message : 'Connection failed'
      return false
    } finally {
      uiStore.setLoading(false)
    }
  }

  function getAssetThumbnailUrl(assetId: string, size: 'thumbnail' | 'preview' = 'preview'): string {
    if (!authStore.immichBaseUrl) return ''
    return `${authStore.apiBaseUrl}/assets/${assetId}/thumbnail?size=${size}`
  }

  function getPersonThumbnailUrl(personId: string): string {
    if (!authStore.immichBaseUrl) return ''
    return `${authStore.apiBaseUrl}/people/${personId}/thumbnail`
  }

  // Empty when the built-in proxy adds the key (server key mode)
  function getAuthHeaders(): Record<string, string> {
    return authStore.apiKey ? { 'x-api-key': authStore.apiKey } : {}
  }

  async function fetchAlbums(): Promise<ImmichAlbum[]> {
    // Immich v2 lists only owned albums without ?shared=true; v3 lists both and ignores it
    const [ownedAlbums, sharedAlbums] = await Promise.all([
      apiRequest<ImmichAlbum[]>('/albums'),
      apiRequest<ImmichAlbum[]>('/albums?shared=true'),
    ])
    const albumMap = new Map<string, ImmichAlbum>()
    for (const album of [...ownedAlbums, ...sharedAlbums]) {
      if (!albumMap.has(album.id)) albumMap.set(album.id, album)
    }
    return Array.from(albumMap.values()).sort((a, b) => a.albumName.localeCompare(b.albumName))
  }

  // Named, visible people, in Immich's own order (favourites and most photos first)
  async function fetchPeople(): Promise<ImmichPerson[]> {
    const people: ImmichPerson[] = []
    for (let page = 1; page <= 10; page++) {
      const response = await apiRequest<PeopleResponse>(`/people?withHidden=false&size=500&page=${page}`)
      people.push(...(response.people ?? []))
      if (!response.hasNextPage) break
    }
    return people.filter((person) => person.name.trim() !== '' && !person.isHidden)
  }

  return {
    error,
    apiRequest,
    testConnection,
    getAssetThumbnailUrl,
    getPersonThumbnailUrl,
    getAuthHeaders,
    fetchAlbums,
    fetchPeople,
  }
}
