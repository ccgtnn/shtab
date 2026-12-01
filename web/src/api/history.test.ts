import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { historyRepository, mapHistoryResult } from './history'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(() => vi.clearAllMocks())
const result = {
  days_added: 1,
  days_updated: 0,
  sleep_added: 1,
  entries_added: 2,
  trackers_created: 1,
  skipped: 3,
  errors: [{ section: 'days', index: 2, message: 'Некорректная дата' }],
}
it('sends the selected payload only to import_history and maps its summary', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: result, error: null })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  const payload = {
    source: 'notion' as const,
    trackers: [],
    days: [{ date: '2025-01-08', note: 'Запись А' }],
  }
  expect(await historyRepository.importHistory(payload)).toMatchObject({
    daysAdded: 1,
    entriesAdded: 2,
    skipped: 3,
    errors: [{ index: 2 }],
  })
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(rpc).toHaveBeenCalledWith('import_history', { p_payload: payload })
})
it('does not accept a malformed server report', () => {
  expect(() => mapHistoryResult({ ...result, skipped: -1 })).toThrow('результат')
  expect(() =>
    mapHistoryResult({ ...result, errors: [{ section: 'unknown', index: 0, message: 'Пример' }] }),
  ).toThrow('результат')
})
it('returns a safe error without exposing an upstream message or file contents', async () => {
  vi.mocked(getClient).mockReturnValue({
    rpc: vi
      .fn()
      .mockResolvedValue({
        data: null,
        error: { code: '22023', message: 'Вымышленное содержимое файла А' },
      }),
  } as unknown as ReturnType<typeof getClient>)
  await expect(
    historyRepository.importHistory({ source: 'notion', trackers: [], days: [] }),
  ).rejects.toThrow('Проверьте подключение')
})
