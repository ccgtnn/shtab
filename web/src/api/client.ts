import { authFetch } from './auth-fetch'
import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

let client: ReturnType<typeof createClient<Database>> | undefined
export function getClient() {
  if (client) return client
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!url || !key) throw new Error('Подключение ещё не настроено. Обновите приложение позже.')
  client = createClient<Database>(url, key, { global:{fetch:authFetch}, auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  return client
}
