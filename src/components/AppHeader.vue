<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { usePreferencesStore } from '@/stores/preferences'
import { useSkippedStore } from '@/stores/skipped'
import { useUiStore } from '@/stores/ui'
import { isDefaultQueue, sourceLabel } from '@/lib/search'
import AppLogo from '@/components/AppLogo.vue'
import BottomSheet from '@/components/BottomSheet.vue'
import SettingsSheet from '@/components/SettingsSheet.vue'

const emit = defineEmits<{
  openQueue: []
}>()

const uiStore = useUiStore()
const authStore = useAuthStore()
const preferences = usePreferencesStore()
const skipped = useSkippedStore()
const router = useRouter()
const showSettings = ref(false)
const showResetModal = ref(false)

const queueLabel = computed(() => sourceLabel(preferences.queue.source))
const customQueue = computed(() => !isDefaultQueue(preferences.queue))

function logout() {
  showSettings.value = false
  authStore.clearConfig()
  uiStore.resetStats()
  router.push('/login')
}

function openResetModal() {
  showSettings.value = false
  showResetModal.value = true
}

function confirmReset() {
  uiStore.resetStats()
  skipped.clear()
  uiStore.toast('Counters and skipped photos cleared', 'info', 1500)
  showResetModal.value = false
}
</script>

<template>
  <header class="mx-auto flex h-14 w-full max-w-4xl shrink-0 items-center gap-2 px-safe">
    <div class="flex min-w-0 shrink-0 items-center gap-2.5">
      <AppLogo class="size-7 shrink-0 rounded-lg" />
      <h1 class="truncate text-base font-semibold tracking-tight">Immich Rate</h1>
    </div>

    <!-- Current queue; opens the picker -->
    <button
      type="button"
      class="ml-auto flex h-9 min-w-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors"
      :class="customQueue ? 'bg-primary text-primary-fg' : 'bg-field hover:bg-field-strong'"
      aria-label="Choose the queue"
      data-testid="queue-chip"
      @click="emit('openQueue')"
    >
      <svg class="size-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 4h18l-7 8v6l-4 2v-8L3 4z" />
      </svg>
      <span class="truncate">{{ queueLabel }}</span>
      <span v-if="preferences.queue.oldestFirst" class="shrink-0 text-xs opacity-80">· oldest</span>
      <span v-if="preferences.queue.rerate" class="shrink-0 text-xs opacity-80">· re-rate</span>
    </button>

    <button
      type="button"
      class="-mr-1.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-fg transition-colors hover:bg-field"
      aria-label="Settings"
      title="Settings"
      @click="showSettings = true"
    >
      <svg class="size-[1.375rem]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    </button>
  </header>

  <SettingsSheet :open="showSettings" @close="showSettings = false" @reset="openResetModal" @logout="logout" />

  <BottomSheet :open="showResetModal" title="Reset counters?" size="sm" @close="showResetModal = false">
    <p class="text-sm text-muted">
      This clears the counters of this device and brings skipped photos back into the queue. Ratings in Immich stay as they are.
    </p>
    <div class="mt-5 grid grid-cols-2 gap-2">
      <button type="button" class="h-11 rounded-xl bg-field font-medium transition-colors hover:bg-field-strong" @click="showResetModal = false">
        Cancel
      </button>
      <button type="button" class="h-11 rounded-xl bg-primary font-semibold text-primary-fg transition hover:opacity-90" @click="confirmReset">
        Reset
      </button>
    </div>
  </BottomSheet>
</template>
