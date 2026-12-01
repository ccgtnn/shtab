import type { RouteRecordRaw } from 'vue-router'
import './trackers.css'
export const trackerRoutes: RouteRecordRaw[] = [
  { path: '/trackers', component: () => import('./TrackersView.vue'), meta: { title: 'Трекеры' } },
  { path: '/more/trackers', component: () => import('./TrackerSettingsView.vue'), meta: { title: 'Настройки трекеров' } },
]
