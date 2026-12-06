<script setup lang="ts">
import { useUiStore } from '@/stores/ui'
import BottomSheet from '@/components/BottomSheet.vue'

const uiStore = useUiStore()

const steps = [
  {
    icon: '★',
    tone: 'bg-favorite/15 text-favorite',
    title: 'Drag right for stars',
    text: 'The further you drag, the more stars, up to 5. Let go to save. 5 stars also makes it a favourite.',
    keys: 'Or press → until the stars are right and wait a moment; or press 1–5',
  },
  {
    icon: '✕',
    tone: 'bg-delete/15 text-delete',
    title: 'Drag left to reject',
    text: 'The photo is marked as rejected in Immich. Nothing is deleted. Let go near the middle to cancel.',
    keys: 'Or press ← and wait a moment, or R',
  },
  {
    icon: '↓',
    tone: 'bg-field text-fg',
    title: 'Flick down to skip',
    text: 'The photo stays unrated and comes back after the rest of the queue.',
    keys: 'Or press ↓',
  },
  {
    icon: '▦',
    tone: 'bg-field text-fg',
    title: 'Tap a burst to see all of it',
    text: 'Photos taken within 5 seconds share one card. Pick the best one; the other unrated ones get rejected.',
    keys: 'Or press B',
  },
  {
    icon: '↶',
    tone: 'bg-field text-fg',
    title: 'Undo',
    text: 'Puts back the old rating and favourite of every photo the last action changed.',
    keys: 'Or press Ctrl+Z, Cmd+Z or U',
  },
]
</script>

<template>
  <BottomSheet :open="uiStore.showTutorial" title="How it works" size="md" @close="uiStore.closeTutorial()">
    <ul class="space-y-4">
      <li v-for="step in steps" :key="step.title" class="flex items-start gap-3.5">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-full text-lg font-bold" :class="step.tone">
          {{ step.icon }}
        </span>
        <span>
          <span class="block font-medium">{{ step.title }}</span>
          <span class="block text-sm text-muted">{{ step.text }} <span class="hidden pointer-fine:inline">{{ step.keys }}.</span></span>
        </span>
      </li>
    </ul>
    <button
      type="button"
      class="mt-6 h-12 w-full rounded-xl bg-primary font-semibold text-primary-fg transition hover:opacity-90 active:scale-[0.99]"
      @click="uiStore.closeTutorial()"
    >
      Start rating
    </button>
  </BottomSheet>
</template>
