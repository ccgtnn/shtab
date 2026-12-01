import { getClient } from './client'
import type { HistoryPayload, HistoryResult } from './history.models'
const body = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Неверный результат импорта.')
  return value as Record<string, unknown>
}
const count = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0)
    throw new Error('Неверный результат импорта.')
  return value
}
export function mapHistoryResult(value: unknown): HistoryResult {
  const result = body(value)
  if (!Array.isArray(result.errors)) throw new Error('Неверный результат импорта.')
  return {
    daysAdded: count(result.days_added),
    daysUpdated: count(result.days_updated),
    sleepAdded: count(result.sleep_added),
    entriesAdded: count(result.entries_added),
    trackersCreated: count(result.trackers_created),
    skipped: count(result.skipped),
    errors: result.errors.map((value) => {
      const error = body(value)
      if (
        !['days', 'trackers', 'payload'].includes(String(error.section)) ||
        typeof error.message !== 'string'
      )
        throw new Error('Неверный результат импорта.')
      return {
        section: error.section as HistoryResult['errors'][number]['section'],
        index: count(error.index),
        message: error.message,
      }
    }),
  }
}
export const historyRepository = {
  async importHistory(payload: HistoryPayload): Promise<HistoryResult> {
    // One direct RPC, deliberately outside drafts, IndexedDB and the offline write queue.
    const { data, error } = await getClient().rpc('import_history', { p_payload: payload })
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883')
        throw new Error('Импорт ещё не доступен. Попробуйте после обновления приложения.')
      throw new Error('Не удалось завершить импорт. Проверьте подключение и повторите попытку.')
    }
    return mapHistoryResult(data)
  },
}
