<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useUiStore } from '@/stores/ui'
import { useImmich } from '@/composables/useImmich'
import AuthLayout from '@/components/AuthLayout.vue'

const router = useRouter()
const authStore = useAuthStore()
const uiStore = useUiStore()
const { testConnection, error: connectionError } = useImmich()

// The Docker image can announce the Immich URL; then only the API key is needed
const fixedServerUrl = authStore.configuredServerUrl
const serverUrl = ref(fixedServerUrl || authStore.serverUrl || '')
const apiKey = ref(authStore.apiKey || '')
const error = ref('')
const isSubmitting = ref(false)

async function handleSubmit() {
  error.value = ''
  if (!serverUrl.value.trim()) {
    error.value = 'Please enter your Immich server URL'
    return
  }
  if (!apiKey.value.trim()) {
    error.value = 'Please enter your API key'
    return
  }

  isSubmitting.value = true
  authStore.setConfig(serverUrl.value.trim(), apiKey.value.trim())
  const success = await testConnection()

  if (success) {
    uiStore.toast('Connected', 'success')
    router.push('/')
  } else {
    error.value = connectionError.value
      ? `Failed to connect: ${connectionError.value}`
      : 'Failed to connect. Please check your URL and API key.'
    authStore.clearConfig()
  }
  isSubmitting.value = false
}
</script>

<template>
  <AuthLayout subtitle="Rate your photos with one drag">
    <form class="space-y-5" @submit.prevent="handleSubmit">
      <div v-if="!fixedServerUrl">
        <label for="serverUrl" class="mb-1.5 block text-sm font-medium">Immich Server URL</label>
        <input
          id="serverUrl"
          v-model="serverUrl"
          type="url"
          inputmode="url"
          autocomplete="url"
          autocapitalize="off"
          placeholder="https://immich.example.com"
          class="h-12 w-full rounded-xl border border-transparent bg-field px-4 text-fg transition placeholder:text-muted focus:border-fg/20 focus:outline-none focus:ring-4 focus:ring-fg/10"
        />
      </div>
      <p v-else class="text-center text-sm text-muted">Immich at {{ fixedServerUrl }}</p>

      <div>
        <label for="apiKey" class="mb-1.5 block text-sm font-medium">API Key</label>
        <input
          id="apiKey"
          v-model="apiKey"
          type="password"
          autocomplete="current-password"
          placeholder="Your Immich API key"
          class="h-12 w-full rounded-xl border border-transparent bg-field px-4 text-fg transition placeholder:text-muted focus:border-fg/20 focus:outline-none focus:ring-4 focus:ring-fg/10"
        />
        <p class="mt-2 text-xs text-muted">
          Create one in Immich: Account Settings → API Keys, with the permissions user.read, asset.read, asset.view,
          asset.update, album.read and person.read.
        </p>
      </div>

      <div v-if="error" role="alert" class="rounded-xl bg-delete/10 px-4 py-3 text-sm text-delete">
        {{ error }}
      </div>

      <button
        type="submit"
        :disabled="isSubmitting"
        class="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-semibold text-primary-fg transition hover:opacity-90 active:scale-[0.99] disabled:opacity-50"
      >
        <svg v-if="isSubmitting" class="size-5 animate-spin" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        {{ isSubmitting ? 'Connecting…' : 'Connect' }}
      </button>
    </form>
  </AuthLayout>
</template>
