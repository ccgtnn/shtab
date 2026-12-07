import type { Session } from '@supabase/supabase-js'
import { getClient } from './client'
import { ensureSettings } from './settings'

export interface UserSession { userId: string }
const mapSession = (session: Session | null): UserSession | null => session ? { userId: session.user.id } : null
function prepareSettings(userId: string) {
  if (navigator.onLine) void ensureSettings(userId).catch(() => {})
  else window.addEventListener('online', () => { void authRepository.session().catch(() => {}) }, { once: true })
}
export const authRepository = {
  async session(): Promise<UserSession | null> {
    const { data, error } = await getClient().auth.getSession()
    if (error) throw new Error('Не удалось проверить вход. Попробуйте ещё раз.')
    if (data.session) prepareSettings(data.session.user.id)
    return mapSession(data.session)
  },
  onChange(callback: (session: UserSession | null) => void) {
    const { data } = getClient().auth.onAuthStateChange((event, session) => {
      if(session||event==='SIGNED_OUT')queueMicrotask(()=>callback(mapSession(session)))
    })
    return () => data.subscription.unsubscribe()
  },
  async signIn(email: string, password: string) {
    const { data, error } = await getClient().auth.signInWithPassword({ email, password })
    if (error) throw new Error('Не удалось войти. Проверьте почту, пароль и подключение.')
    if (data.session) prepareSettings(data.session.user.id)
    return mapSession(data.session)
  },
  async signOut() {
    const { error } = await getClient().auth.signOut()
    if (error) throw new Error('Не удалось выйти. Попробуйте ещё раз.')
  },
}
