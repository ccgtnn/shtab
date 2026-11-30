import type { RouteRecordRaw } from 'vue-router'
import './today.css'
export const todayRoutes: RouteRecordRaw[] = [
  { path: '/today', component: () => import('./TodayView.vue'), meta: { title: 'Сегодня' } },
  {
    path: '/more/trackers',
    component: () => import('./TrackerSettingsView.vue'),
    meta: { title: 'Настройки трекеров' },
  },
  {
    path: '/trackers',
    component: () => import('./TrackerSettingsView.vue'),
    meta: { title: 'Трекеры' },
  },
]
