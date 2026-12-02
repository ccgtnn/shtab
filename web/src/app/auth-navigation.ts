import type { NavigationGuard } from 'vue-router'
import type { UserSession } from '@/api'

export function loginReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value)) return '/today'
  if (value.split(/[?#]/)[0]?.replace(/\/+$/, '') === '/login') return '/today'
  return value
}
export function sessionGuard(store: { initialize(): Promise<void>; session: UserSession | null }): NavigationGuard {
  return async (to) => {
    await store.initialize()
    if (!to.meta.public && !store.session) return { name: 'login', query: { returnTo: to.fullPath } }
    if (to.name === 'login' && store.session) return loginReturnTo(to.query.returnTo)
  }
}
