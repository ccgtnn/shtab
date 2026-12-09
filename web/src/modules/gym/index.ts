import type { RouteRecordRaw } from 'vue-router'
export const gymRoutes: RouteRecordRaw[] = [
  { path: '/gym/barbell', component: () => import('./GymBarbellView.vue'), props: route => ({ date: typeof route.query.date === 'string' ? route.query.date : undefined }), meta: { title: 'Силовая тренировка' } },
  { path: '/gym', component: () => import('./GymView.vue'), props: route => ({ date: typeof route.query.date === 'string' ? route.query.date : undefined }), meta: { title: 'Тренировки' } },
  { path: '/training', redirect: route => ({ path: '/gym', query: route.query }) },
  { path: '/more/gym', component: () => import('./GymSettingsView.vue'), meta: { title: 'Упражнения' } },
]
