import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useImmich } from '@/composables/useImmich'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach(async (to) => {
  const authStore = useAuthStore()
  // Server key mode skips the sign-in form, which otherwise learns the person's name
  if (authStore.serverKey && !authStore.currentUserName) await useImmich().testConnection()
  if (authStore.isLoggedIn && to.path === '/login') return '/'
  if (!authStore.isLoggedIn && to.meta.requiresAuth) return '/login'
  return true
})

export default router
