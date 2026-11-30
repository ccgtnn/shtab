import { getClient } from './client'
export async function ensureSettings(userId: string): Promise<void> {
  const { error } = await getClient()
    .from('settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (error) throw new Error('Не удалось подготовить настройки. Проверьте подключение.')
}
