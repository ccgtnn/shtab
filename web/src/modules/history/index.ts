import type { RouteRecordRaw } from 'vue-router'
import './history.css'
export const historyRoutes: RouteRecordRaw[] = [
  {
    path: '/more/import-history',
    component: () => import('./ImportHistoryView.vue'),
    meta: { title: 'Импорт истории' },
  },
]
