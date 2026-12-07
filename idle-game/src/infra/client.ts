import { authFetch } from './auth-fetch'
import { createClient } from '@supabase/supabase-js'
import { Offline, SessionChanged } from './contracts'
// Only the game RPC surface is declared; no direct table operations or web types.
type GameDatabase = {
  public: {
    Tables: Record<never, never>
    Views: Record<never, never>
    Functions: {
      game_profile: { Args: { p_days: number }; Returns: unknown }
      game_feed: { Args: Record<never, never>; Returns: unknown }
      game_load: { Args: Record<never, never>; Returns: unknown }
      game_write: { Args: { p_payload: Record<string, unknown>; p_idempotency_key: string; p_event_at: string }; Returns: unknown }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}
let client: ReturnType<typeof createClient<GameDatabase>> | undefined
export function getGameClient() {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) throw new Error('Подключение не настроено.')
  client = createClient<GameDatabase>(url, key, { global:{fetch:authFetch}, auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  return client
}
export async function readSession() {
  const { data, error } = await getGameClient().auth.getSession()
  if (error) {
    if (error.name === 'AuthSessionMissingError') return null
    if (error.name === 'AuthRetryableFetchError' || !error.status || error.status >= 500) throw new Offline()
    throw new Error('Не удалось проверить вход.')
  }
  return data.session
}
export async function authorization(userId: string) {
  const session = await readSession()
  if (!session || session.user.id !== userId) throw new SessionChanged()
  return 'Bearer ' + session.access_token
}
export function onSessionChange(callback: (userId: string | null) => void) {
  const { data } = getGameClient().auth.onAuthStateChange((event, session) => {
    if(session||event==='SIGNED_OUT')queueMicrotask(()=>callback(session?.user.id??null))
  })
  return () => data.subscription.unsubscribe()
}
