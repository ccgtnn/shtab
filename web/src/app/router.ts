import { createRouter, createWebHashHistory } from 'vue-router'
import { gymRoutes } from '@/modules/gym'
import { trackerRoutes } from '@/modules/trackers'
import { todayRoutes } from '@/modules/today'
import { sectionRoutes } from '@/modules/sections'
import { historyRoutes } from '@/modules/history'
import { overviewRoutes } from '@/modules/overview'
import { useSessionStore } from './stores/session'
import { sessionGuard } from './auth-navigation'
import { aiAccessRoutes } from '@/modules/ai-access'

export const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/login',
      name: 'login',
      component: () => import('./views/LoginView.vue'),
      meta: { public: true },
    },
    { path: '/', redirect: '/today' },
    ...sectionRoutes,
    ...gymRoutes,
    ...todayRoutes,
    ...trackerRoutes,
    ...historyRoutes,
    ...overviewRoutes,
    ...aiAccessRoutes,
    { path: '/more', component: () => import('./views/SettingsView.vue'), meta: { title: 'Ещё' } },
    { path: '/dev/kit', component: () => import('./views/KitView.vue'), meta: { title: 'UI-кит' } },
    { path: '/:pathMatch(.*)*', redirect: '/today' },
  ],
})
router.beforeEach((...args) => sessionGuard(useSessionStore())(...args))
