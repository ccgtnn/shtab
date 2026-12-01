import type { RouteRecordRaw } from 'vue-router'
import './today.css'
export const todayRoutes: RouteRecordRaw[] = [
  { path: '/today', component: () => import('./TodayView.vue'), props: route => ({ date: typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : undefined }), meta: { title: 'Сегодня' } },
  {
    path: '/more/trackers',
    component: () => import('./TrackerSettingsView.vue'),
    meta: { title: 'Настройки трекеров' },
  },
  {
    path: '/trackers',
    component: () => import('./TrackersView.vue'),
    meta: { title: 'Трекеры' },
  },
]
