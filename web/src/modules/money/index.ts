import type { RouteRecordRaw } from 'vue-router'
import './money.css'
export const moneyRoutes: RouteRecordRaw[] = [
  { path: '/money', component: () => import('./MoneyView.vue'), meta: { title: 'Деньги' } },
  { path: '/more/money', component: () => import('./MoneySettingsView.vue'), meta: { title: 'Счета и долги' } },
]

export { default as OperationSheet } from './OperationSheet.vue'
export { useMoney } from './useMoney'
