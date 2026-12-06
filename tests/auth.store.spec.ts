import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '@/stores/auth'

describe('auth store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
  })

  afterEach(() => {
    delete window.__IMMICH_SWIPE__
  })

  it('stores a login and restores it after a reload', () => {
    useAuthStore().setConfig('https://immich.example.com/', 'key-1', 'Alice')

    setActivePinia(createPinia())
    const auth = useAuthStore()
    expect(auth.isLoggedIn).toBe(true)
    expect(auth.serverUrl).toBe('https://immich.example.com')
    expect(auth.apiKey).toBe('key-1')
    expect(auth.currentUserName).toBe('Alice')
    expect(auth.apiBaseUrl).toBe('https://immich.example.com/api')
  })

  it('ignores a stored login without an API key', () => {
    localStorage.setItem('immich-swipe-config', JSON.stringify({ serverUrl: 'https://immich.example.com' }))
    expect(useAuthStore().isLoggedIn).toBe(false)
  })

  it('logging out forgets the login', () => {
    const auth = useAuthStore()
    auth.setConfig('https://immich.example.com', 'key-1')
    auth.clearConfig()
    expect(auth.isLoggedIn).toBe(false)
    expect(localStorage.getItem('immich-swipe-config')).toBeNull()
  })

  it('reads the Immich URL announced by the Docker image', () => {
    window.__IMMICH_SWIPE__ = { proxy: true, serverUrl: 'https://photos.example.com/' }
    expect(useAuthStore().configuredServerUrl).toBe('https://photos.example.com')
  })

  it('ignores an announced Immich URL that is not http(s)', () => {
    window.__IMMICH_SWIPE__ = { proxy: true, serverUrl: 'javascript:alert(1)' }
    expect(useAuthStore().configuredServerUrl).toBe('')
  })

  it('is signed in without a stored key when the server adds the key', () => {
    window.__IMMICH_SWIPE__ = { proxy: true, serverKey: true, serverUrl: 'https://photos.example.com' }
    const auth = useAuthStore()
    expect(auth.serverKey).toBe(true)
    expect(auth.isLoggedIn).toBe(true)
    expect(auth.apiKey).toBe('')
    expect(auth.apiBaseUrl).toBe(`${window.location.origin}/api`)
  })

  it('ignores a server key without the built-in proxy', () => {
    window.__IMMICH_SWIPE__ = { proxy: false, serverKey: true }
    const auth = useAuthStore()
    expect(auth.serverKey).toBe(false)
    expect(auth.isLoggedIn).toBe(false)
  })
})
