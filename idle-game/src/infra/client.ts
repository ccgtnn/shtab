import { createClient } from '@supabase/supabase-js'
import { Offline, SessionChanged } from './contracts'
let client: ReturnType<typeof createClient> | undefined
export function getGameClient() {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) throw new Error('Подключение не настроено.')
  client = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  return client
}
export async function readSession() {
  const { data, error } = await getGameClient().auth.getSession()
  if (error) {
    if (error.name === 'AuthSessionMissingError') return null
    if (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500) throw new Offline()
    return null
  }
  return data.session
}
export async function authorization(userId: string) {
  const session = await readSession()
  if (!session || session.user.id !== userId) throw new SessionChanged()
  return 'Bearer ' + session.access_token
}
export function onSessionChange(callback: (userId: string | null) => void) {
  const { data } = getGameClient().auth.onAuthStateChange((_event, session) => callback(session?.user.id ?? null))
  return () => data.subscription.unsubscribe()
}
