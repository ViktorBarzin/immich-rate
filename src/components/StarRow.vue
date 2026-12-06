<script setup lang="ts">
// Filled and empty stars for a 1-5 value
withDefaults(defineProps<{ value: number; max?: number }>(), { max: 5 })
</script>

<template>
  <span class="inline-flex items-center leading-none" :aria-label="`${value} of ${max} stars`" role="img">
    <span v-for="n in max" :key="n" :class="n <= value ? '' : 'opacity-35'">★</span>
  </span>
</template>
