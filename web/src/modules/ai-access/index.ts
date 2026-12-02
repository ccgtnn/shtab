import type { RouteRecordRaw } from 'vue-router'
import './ai-access.css'
export const aiAccessRoutes: RouteRecordRaw[] = [
  { path: '/oauth/consent', component: () => import('./ConsentView.vue'), meta: { title: 'Доступ ИИ' } },
  { path: '/more/ai-access', component: () => import('./AiAccessView.vue'), meta: { title: 'Доступы ИИ' } },
]
