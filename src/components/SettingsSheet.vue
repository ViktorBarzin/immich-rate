<script setup lang="ts">
import { computed } from 'vue'
import { useUiStore } from '@/stores/ui'
import { useAuthStore } from '@/stores/auth'
import { useSkippedStore } from '@/stores/skipped'
import BottomSheet from '@/components/BottomSheet.vue'
import SegmentedControl from '@/components/SegmentedControl.vue'

defineProps<{ open: boolean }>()

const emit = defineEmits<{
  close: []
  reset: []
  logout: []
}>()

const uiStore = useUiStore()
const authStore = useAuthStore()
const skipped = useSkippedStore()

const themeOptions = [
  { value: 'light' as const, label: 'Light' },
  { value: 'dark' as const, label: 'Dark' },
]

const theme = computed({
  get: () => (uiStore.isDarkMode ? 'dark' : 'light'),
  set: (value) => {
    if ((value === 'dark') !== uiStore.isDarkMode) uiStore.toggleDarkMode()
  },
})

function showTutorial() {
  emit('close')
  uiStore.openTutorial()
}

const serverHost = computed(() => {
  try {
    return new URL(authStore.immichBaseUrl).host
  } catch {
    return authStore.immichBaseUrl
  }
})
</script>

<template>
  <BottomSheet :open="open" title="Settings" @close="emit('close')">
    <div class="-mx-5 flex-1 space-y-6 overflow-y-auto px-5 pb-1">
      <section>
        <h3 class="mb-2 text-sm font-medium text-muted">Appearance</h3>
        <SegmentedControl v-model="theme" label="Appearance" :options="themeOptions" />
      </section>

      <section>
        <h3 class="mb-2 text-sm font-medium text-muted">On this device</h3>
        <div class="flex items-center justify-between gap-4 rounded-2xl bg-field px-4 py-3">
          <span class="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm tabular-nums">
            <span class="flex items-center gap-1.5"><span class="text-favorite">★</span>{{ uiStore.ratedCount }} rated</span>
            <span class="flex items-center gap-1.5"><span class="text-delete">✕</span>{{ uiStore.rejectedCount }} rejected</span>
            <span>{{ skipped.count }} skipped</span>
          </span>
          <button
            type="button"
            class="rounded-full px-3 py-1.5 text-sm font-medium transition-colors hover:bg-field-strong"
            @click="emit('reset')"
          >
            Reset
          </button>
        </div>
      </section>

      <button
        type="button"
        class="flex w-full items-center justify-between rounded-2xl bg-field px-4 py-3 text-left font-medium transition-colors hover:bg-field-strong"
        @click="showTutorial"
      >
        How it works
        <svg class="size-5 text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
        </svg>
      </button>

      <section class="flex items-center justify-between gap-4 border-t border-line pt-5">
        <div class="min-w-0">
          <p class="truncate font-medium">{{ authStore.currentUserName || 'Signed in' }}</p>
          <p class="truncate text-sm text-muted">{{ serverHost }}</p>
        </div>
        <button
          v-if="!authStore.serverKey"
          type="button"
          class="shrink-0 rounded-full bg-field px-4 py-2 text-sm font-medium transition-colors hover:bg-field-strong"
          @click="emit('logout')"
        >
          Log out
        </button>
      </section>
    </div>
  </BottomSheet>
</template>
