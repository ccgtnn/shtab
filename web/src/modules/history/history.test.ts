import { afterEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { historyRepository, writeService, type HistoryResult } from '@/api'
import ImportHistoryView from './ImportHistoryView.vue'
import { historyPreview, parseHistoryFile } from './forms'
vi.mock('@/api', async (original) => ({
  ...(await original<typeof import('@/api')>()),
  historyRepository: { importHistory: vi.fn() },
}))
afterEach(() => {
  vi.restoreAllMocks()
  vi.clearAllMocks()
  localStorage.clear()
})
const report: HistoryResult = {
  daysAdded: 1,
  daysUpdated: 0,
  sleepAdded: 0,
  entriesAdded: 1,
  trackersCreated: 0,
  skipped: 1,
  errors: [{ section: 'days', index: 2, message: 'Некорректная дата' }],
}
const example = {
  source: 'notion',
  trackers: [],
  days: [
    { date: '2025-01-08', note: 'Запись А' },
    { date: 'bad-date', mood: 11 },
  ],
}
function view() {
  return mount(ImportHistoryView, {
    global: { stubs: { RouterLink: { template: '<a><slot /></a>' } } },
  })
}
async function choose(w: ReturnType<typeof view>, text: string | Promise<string>) {
  const input = w.get('input[type=file]')
  Object.defineProperty(input.element, 'files', {
    configurable: true,
    value: [{ text: () => Promise.resolve(text) }],
  })
  await input.trigger('change')
  await flushPromises()
}
it('validates the file envelope but leaves row validation and partial import to SQL', () => {
  const parsed = parseHistoryFile(JSON.stringify(example))
  expect(historyPreview(parsed)).toEqual({
    days: 2,
    trackers: 0,
    start: '2025-01-08',
    end: '2025-01-08',
  })
  expect(parsed.days[1]).toMatchObject({ mood: 11 })
  expect(() => parseHistoryFile('{broken')).toThrow('Неверный JSON')
  expect(() => parseHistoryFile('{"source":"elsewhere","days":[],"trackers":[]}')).toThrow(
    'Неверный JSON',
  )
})
it('previews in memory and imports only after clicking, without storage or the offline queue', async () => {
  vi.mocked(historyRepository.importHistory).mockResolvedValue(report)
  const storage = vi.spyOn(globalThis.Storage.prototype, 'setItem')
  const idb = vi.spyOn(indexedDB, 'open')
  const queue = vi.spyOn(writeService, 'submit').mockResolvedValue({ pending: false })
  const w = view()
  await choose(w, JSON.stringify(example))
  expect(w.get('[aria-label="Предпросмотр"]').text()).toContain('2025-01-08')
  expect(historyRepository.importHistory).not.toHaveBeenCalled()
  await w.get('button').trigger('click')
  await flushPromises()
  expect(historyRepository.importHistory).toHaveBeenCalledWith(example)
  expect(w.get('.history-result').text()).toContain('строка 2')
  expect(w.find('[aria-label="Предпросмотр"]').exists()).toBe(false)
  expect(storage).not.toHaveBeenCalled()
  expect(idb).not.toHaveBeenCalled()
  expect(queue).not.toHaveBeenCalled()
  w.unmount()
})
it('rejects an invalid file without sending it anywhere', async () => {
  const w = view()
  await choose(w, 'not-json')
  expect(w.get('[role=alert]').text()).toContain('Неверный JSON')
  expect(w.get('button').attributes('disabled')).toBeDefined()
  expect(historyRepository.importHistory).not.toHaveBeenCalled()
  w.unmount()
})
it('keeps the selected payload in memory for a manual retry after connection failure', async () => {
  vi.mocked(historyRepository.importHistory)
    .mockRejectedValueOnce(new Error('Network'))
    .mockResolvedValueOnce(report)
  const w = view()
  await choose(w, JSON.stringify(example))
  await w.get('button').trigger('click')
  await flushPromises()
  expect(w.find('[aria-label="Предпросмотр"]').exists()).toBe(true)
  expect(w.get('[role=alert]').text()).toContain('подключение')
  await w.get('button').trigger('click')
  await flushPromises()
  expect(historyRepository.importHistory).toHaveBeenCalledTimes(2)
  w.unmount()
})
it('ignores a slow previous file and forgets the selection when leaving the page', async () => {
  let finish!: (value: string) => void
  const slow = new Promise<string>((resolve) => {
    finish = resolve
  })
  const w = view()
  await choose(w, slow)
  await choose(w, JSON.stringify(example))
  finish(JSON.stringify({ source: 'notion', trackers: [], days: [] }))
  await flushPromises()
  expect(w.get('[aria-label="Предпросмотр"]').text()).toContain('Дней в файле2')
  w.unmount()
  const next = view()
  expect(next.find('[aria-label="Предпросмотр"]').exists()).toBe(false)
  expect(historyRepository.importHistory).not.toHaveBeenCalled()
  next.unmount()
})
