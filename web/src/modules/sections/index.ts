import type { RouteRecordRaw } from 'vue-router'
export const sectionRoutes: RouteRecordRaw[] = [
  { path: '/today', title: 'Сегодня' }, { path: '/overview', title: 'Обзор' },
  { path: '/trackers', title: 'Трекеры' }, { path: '/money', title: 'Деньги' },
  { path: '/training', title: 'Тренировки' },
].map(({ path, title }) => ({ path, component: () => import('./PlaceholderView.vue'), meta: { title } }))
