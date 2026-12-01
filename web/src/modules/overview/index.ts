import type { RouteRecordRaw } from 'vue-router'
export const overviewRoutes: RouteRecordRaw[] = [
  { path: '/overview', component: () => import('./OverviewView.vue'), meta: { title: 'Обзор' } },
]
