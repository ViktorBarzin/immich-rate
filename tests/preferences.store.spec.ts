import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'
import { DEFAULT_QUEUE } from '@/lib/search'

describe('preferences store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setConfig('https://immich.example.com', 'key', 'Alice')
  })

  it('starts with the default queue', () => {
    expect(usePreferencesStore().queue).toEqual(DEFAULT_QUEUE)
  })

  it('remembers the last queue on this device', async () => {
    const queue = { source: { type: 'dates' as const, range: { type: 'year' as const, year: 2021 } }, oldestFirst: true, rerate: false }
    usePreferencesStore().setQueue(queue)
    await nextTick()

    setActivePinia(createPinia())
    expect(usePreferencesStore().queue).toEqual(queue)
  })

  it('"Default queue" resets source and toggles', async () => {
    const prefs = usePreferencesStore()
    prefs.setQueue({ source: { type: 'library' }, oldestFirst: true, rerate: true })
    prefs.resetQueue()
    await nextTick()
    expect(prefs.queue).toEqual(DEFAULT_QUEUE)
  })

  it('ignores stored data it cannot read', () => {
    localStorage.setItem('immich-swipe-preferences:https://immich.example.com:Alice', '{"queue":{"source":{"type":"x"}}}')
    setActivePinia(createPinia())
    expect(usePreferencesStore().queue).toEqual(DEFAULT_QUEUE)
  })

  it('keeps a queue per user', async () => {
    const prefs = usePreferencesStore()
    prefs.setQueue({ source: { type: 'library' }, oldestFirst: true, rerate: false })
    await nextTick()

    useAuthStore().setConfig('https://immich.example.com', 'key-2', 'Bob')
    await nextTick()
    expect(prefs.queue).toEqual(DEFAULT_QUEUE)
  })
})
