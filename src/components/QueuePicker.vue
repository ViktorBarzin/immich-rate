<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useImmich } from '@/composables/useImmich'
import { usePreferencesStore } from '@/stores/preferences'
import { isDefaultQueue } from '@/lib/search'
import type { DateRange, QueueSettings, QueueSource } from '@/lib/search'
import type { ImmichAlbum, ImmichPerson } from '@/types/immich'
import AuthImage from '@/components/AuthImage.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const preferences = usePreferencesStore()
const { fetchAlbums, fetchPeople, getPersonThumbnailUrl } = useImmich()

type SourceType = QueueSource['type']
type RangeType = DateRange['type']

const sourceOptions = [
  { value: 'library' as const, label: 'Library' },
  { value: 'album' as const, label: 'Album' },
  { value: 'dates' as const, label: 'Dates' },
  { value: 'person' as const, label: 'Person' },
]
const rangeOptions = [
  { value: 'year' as const, label: 'Year' },
  { value: 'month' as const, label: 'Month' },
  { value: 'custom' as const, label: 'From–to' },
]

// The tab shown can run ahead of the saved queue: "Album" applies once an album is picked
const sourceType = ref<SourceType>(preferences.queue.source.type)
const rangeType = ref<RangeType>('year')
const now = new Date()
const pad = (n: number) => String(n).padStart(2, '0')
const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
const year = ref(now.getFullYear())
const month = ref(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`)
const from = ref(today)
const to = ref(today)
const years = Array.from({ length: now.getFullYear() - 1969 }, (_, i) => now.getFullYear() - i)

const albums = ref<ImmichAlbum[]>([])
const people = ref<ImmichPerson[]>([])
const listError = ref<string | null>(null)
const listLoading = ref(false)
const personQuery = ref('')

function syncFromSaved() {
  const source = preferences.queue.source
  sourceType.value = source.type
  if (source.type === 'dates') {
    const range = source.range
    rangeType.value = range.type
    if (range.type === 'year') year.value = range.year
    if (range.type === 'month') month.value = `${range.year}-${pad(range.month)}`
    if (range.type === 'custom') {
      from.value = range.from
      to.value = range.to
    }
  }
}

async function loadList(type: SourceType) {
  if (type !== 'album' && type !== 'person') return
  if ((type === 'album' && albums.value.length) || (type === 'person' && people.value.length)) return
  listLoading.value = true
  listError.value = null
  try {
    if (type === 'album') albums.value = await fetchAlbums()
    else people.value = await fetchPeople()
  } catch (e) {
    listError.value = e instanceof Error ? e.message : 'Failed to load the list'
  } finally {
    listLoading.value = false
  }
}

watch(
  () => props.open,
  (open) => {
    if (!open) return
    syncFromSaved()
    loadList(sourceType.value)
  }
)

function save(source: QueueSource, extra: Partial<QueueSettings> = {}) {
  const current = preferences.queue
  preferences.setQueue({ source, oldestFirst: current.oldestFirst, rerate: current.rerate, ...extra })
}

function currentRange(): DateRange | null {
  if (rangeType.value === 'year') return { type: 'year', year: year.value }
  if (rangeType.value === 'month') {
    const match = /^(\d{4})-(\d{2})$/.exec(month.value)
    return match ? { type: 'month', year: Number(match[1]), month: Number(match[2]) } : null
  }
  return from.value && to.value ? { type: 'custom', from: from.value, to: to.value } : null
}

function applyDates() {
  const range = currentRange()
  if (range) save({ type: 'dates', range })
}

function setSourceType(type: SourceType) {
  sourceType.value = type
  if (type === 'library') save({ type: 'library' })
  else if (type === 'dates') applyDates()
  else loadList(type)
}

function setRangeType(type: RangeType) {
  rangeType.value = type
  applyDates()
}

function selectAlbum(albumId: string) {
  const album = albums.value.find((item) => item.id === albumId)
  if (album) save({ type: 'album', albumId: album.id, albumName: album.albumName })
}

function selectPerson(person: ImmichPerson) {
  save({ type: 'person', personId: person.id, personName: person.name })
}

const selectedAlbumId = computed(() =>
  preferences.queue.source.type === 'album' ? preferences.queue.source.albumId : ''
)
const selectedPersonId = computed(() =>
  preferences.queue.source.type === 'person' ? preferences.queue.source.personId : ''
)
const filteredPeople = computed(() => {
  const query = personQuery.value.trim().toLowerCase()
  return query ? people.value.filter((person) => person.name.toLowerCase().includes(query)) : people.value
})

const toggles = [
  { key: 'oldestFirst' as const, title: 'Oldest first', text: 'Start with the oldest photos' },
  { key: 'rerate' as const, title: 'Re-rate', text: 'Also show rated photos with their stars; no burst grouping' },
]

function toggle(key: 'oldestFirst' | 'rerate') {
  preferences.setQueue({ ...preferences.queue, [key]: !preferences.queue[key] })
}

function resetToDefault() {
  preferences.resetQueue()
  syncFromSaved()
}

const field =
  'h-11 w-full rounded-xl border border-transparent bg-field px-3 text-fg focus:border-fg/20 focus:outline-none focus:ring-4 focus:ring-fg/10'
</script>

<template>
  <BottomSheet :open="open" title="Queue" subtitle="Which photos to rate" size="md" @close="emit('close')">
    <div class="-mx-5 flex-1 space-y-5 overflow-y-auto px-5 pb-1">
      <section>
        <SegmentedControl label="Source" :options="sourceOptions" :model-value="sourceType" @update:model-value="setSourceType" />

        <!-- Album -->
        <div v-if="sourceType === 'album'" class="mt-3">
          <p v-if="listError" class="rounded-xl bg-delete/10 px-4 py-3 text-sm text-delete">{{ listError }}</p>
          <select
            v-else
            aria-label="Album"
            :class="field"
            :value="selectedAlbumId"
            :disabled="listLoading && albums.length === 0"
            @change="selectAlbum(($event.target as HTMLSelectElement).value)"
          >
            <option value="" disabled>{{ listLoading ? 'Loading albums…' : 'Choose an album…' }}</option>
            <option v-for="album in albums" :key="album.id" :value="album.id">
              {{ album.albumName }}{{ album.assetCount !== undefined ? ` (${album.assetCount})` : '' }}
            </option>
          </select>
        </div>

        <!-- Dates -->
        <div v-else-if="sourceType === 'dates'" class="mt-3 space-y-2">
          <SegmentedControl label="Date range" :options="rangeOptions" :model-value="rangeType" @update:model-value="setRangeType" />
          <select v-if="rangeType === 'year'" v-model.number="year" aria-label="Year" :class="field" @change="applyDates">
            <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
          </select>
          <input v-else-if="rangeType === 'month'" v-model="month" type="month" aria-label="Month" :class="field" @change="applyDates" />
          <div v-else class="grid grid-cols-2 gap-2">
            <label class="text-xs text-muted">
              From
              <input v-model="from" type="date" :class="[field, 'mt-1']" @change="applyDates" />
            </label>
            <label class="text-xs text-muted">
              To
              <input v-model="to" type="date" :class="[field, 'mt-1']" @change="applyDates" />
            </label>
          </div>
        </div>

        <!-- Person -->
        <div v-else-if="sourceType === 'person'" class="mt-3 space-y-2">
          <p v-if="listError" class="rounded-xl bg-delete/10 px-4 py-3 text-sm text-delete">{{ listError }}</p>
          <template v-else>
            <input v-model="personQuery" type="search" placeholder="Search people" aria-label="Search people" :class="field" />
            <p v-if="listLoading" class="px-1 text-sm text-muted">Loading people…</p>
            <p v-else-if="filteredPeople.length === 0" class="px-1 text-sm text-muted">No named people found.</p>
            <ul class="max-h-64 space-y-1 overflow-y-auto">
              <li v-for="person in filteredPeople" :key="person.id">
                <button
                  type="button"
                  class="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors"
                  :class="person.id === selectedPersonId ? 'bg-field-strong font-semibold' : 'hover:bg-field'"
                  :aria-pressed="person.id === selectedPersonId"
                  @click="selectPerson(person)"
                >
                  <AuthImage :src="getPersonThumbnailUrl(person.id)" :alt="person.name" class="size-9 shrink-0 rounded-full object-cover" />
                  <span class="truncate">{{ person.name }}</span>
                </button>
              </li>
            </ul>
          </template>
        </div>

        <p v-else class="mt-2 text-sm text-muted">Your whole library, starting with the latest photos.</p>
      </section>

      <section class="space-y-2">
        <button
          v-for="item in toggles"
          :key="item.key"
          type="button"
          role="switch"
          :aria-checked="preferences.queue[item.key]"
          class="flex w-full items-center justify-between gap-4 rounded-2xl bg-field px-4 py-3 text-left"
          @click="toggle(item.key)"
        >
          <span>
            <span class="block font-medium">{{ item.title }}</span>
            <span class="block text-sm text-muted">{{ item.text }}</span>
          </span>
          <span class="relative h-7 w-12 shrink-0 rounded-full transition-colors" :class="preferences.queue[item.key] ? 'bg-primary' : 'bg-field-strong'">
            <span
              class="absolute top-0.5 size-6 rounded-full shadow transition-all"
              :class="preferences.queue[item.key] ? 'left-[1.375rem] bg-primary-fg' : 'left-0.5 bg-white'"
            />
          </span>
        </button>
      </section>

      <button
        type="button"
        class="h-11 w-full rounded-xl bg-field font-medium transition-colors hover:bg-field-strong disabled:opacity-40"
        :disabled="isDefaultQueue(preferences.queue)"
        @click="resetToDefault"
      >
        Default queue
      </button>
    </div>
  </BottomSheet>
</template>
