import type { RouteRecordRaw } from 'vue-router'
export const sectionRoutes: RouteRecordRaw[] = [
  { path: '/money', title: 'Деньги' },
].map(({ path, title }) => ({ path, component: () => import('./PlaceholderView.vue'), meta: { title } }))
