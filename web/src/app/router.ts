import { createRouter, createWebHashHistory } from 'vue-router'
import { gymRoutes } from '@/modules/gym'
import { trackerRoutes } from '@/modules/trackers'
import { moneyRoutes } from '@/modules/money'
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
    ...moneyRoutes,
    ...gymRoutes,
    { path: '/today', component: () => import('./views/TodayRoute.vue'), props: route => ({ date: typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : undefined }), meta: { title: 'Сегодня' } },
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
