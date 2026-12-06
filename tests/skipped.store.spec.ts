import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useSkippedStore } from '@/stores/skipped'

describe('skipped store', () => {
  beforeEach(() => {
    localStorage.clear()
    setActivePinia(createPinia())
    useAuthStore().setConfig('https://immich.example.com', 'key', 'Alice')
  })

  it('remembers skipped photos across reloads', () => {
    useSkippedStore().add(['a', 'b'])

    setActivePinia(createPinia())
    const skipped = useSkippedStore()
    expect(skipped.has('a')).toBe(true)
    expect(skipped.count).toBe(2)
    skipped.remove(['a'])
    expect(skipped.has('a')).toBe(false)
    skipped.clear()
    expect(skipped.count).toBe(0)
  })

  it('keeps skipped photos per user', async () => {
    const skipped = useSkippedStore()
    skipped.add(['a'])
    useAuthStore().setConfig('https://immich.example.com', 'key-2', 'Bob')
    await nextTick()
    expect(skipped.has('a')).toBe(false)
  })
})
