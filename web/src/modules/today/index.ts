import type { RouteRecordRaw } from 'vue-router'
import './today.css'
import './health.css'
import './pills.css'
import './tasks.css'
import './activities.css'
export const todayRoutes: RouteRecordRaw[] = [
  { path: '/today', component: () => import('./TodayView.vue'), props: route => ({ date: typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date) ? route.query.date : undefined }), meta: { title: 'Сегодня' } },
]
