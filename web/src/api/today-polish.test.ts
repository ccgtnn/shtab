import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { ConnectionError, todayRepository } from './today'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(() => vi.clearAllMocks())

it.each(['task_inbox_create', 'entry_clear'])('replays %s only through today_write with identical metadata', async kind => {
  const setHeader = vi.fn().mockResolvedValue({ data: {}, error: null })
  const rpc = vi.fn().mockReturnValue({ setHeader })
  const from = vi.fn()
  const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-a' }, access_token: 'fictional-token-a' } }, error: null })
  vi.mocked(getClient).mockReturnValue({ rpc, from, auth: { getSession } } as unknown as ReturnType<typeof getClient>)
  const op: WriteOperation = { id: 'op-a', userId: 'user-a', date: '2025-01-08', kind, body: { id: 'row-a', title: 'Дело А' }, eventAt: '2025-01-08T12:00:00Z', module: 'today-v1a' }
  await todayRepository.execute(op)
  await todayRepository.execute(op)
  expect(from).not.toHaveBeenCalled()
  expect(rpc).toHaveBeenCalledWith('today_write', { p_date: op.date, p_kind: kind, p_payload: op.body, p_idempotency_key: op.id, p_event_at: op.eventAt })
  expect(rpc.mock.calls[1]).toEqual(rpc.mock.calls[0])
  expect(setHeader.mock.calls).toEqual([['Authorization', 'Bearer fictional-token-a'], ['Authorization', 'Bearer fictional-token-a']])
})
it('keeps offline inbox RPC errors in the retry queue', async () => {
  vi.mocked(getClient).mockReturnValue({ auth: { getSession: async () => ({ data: { session: { user: { id: 'user-a' }, access_token: 'fictional-token-a' } }, error: null }) }, rpc: () => ({ setHeader: async () => ({ error: { message: 'Failed to fetch' } }) }) } as unknown as ReturnType<typeof getClient>)
  await expect(todayRepository.execute({ id: 'op-a', userId: 'user-a', date: '2025-01-08', kind: 'task_inbox_create', body: { id: 'task-a', title: 'Дело А' }, eventAt: '2025-01-08T12:00:00Z', module: 'today-v1a' })).rejects.toBeInstanceOf(ConnectionError)
})

it('loads running tasks across dates using the session RLS and excludes completed or deleted rows', async () => {
  const result = {
    data: [
      {
        id: 'task-a',
        title: 'Дело А',
        date: '2025-01-07',
        is_main: false, weight:1,
        done_at: null,
        timer_started_at: '2025-01-08T11:00:00Z',
        plan_min: null,
        fact_min: 4,
      },
    ],
    error: null,
  }
  const query = {
    select: vi.fn(),
    not: vi.fn(),
    is: vi.fn(),
    order: vi.fn().mockResolvedValue(result),
  }
  query.select.mockReturnValue(query)
  query.not.mockReturnValue(query)
  query.is.mockReturnValue(query)
  vi.mocked(getClient).mockReturnValue({ from: () => query } as unknown as ReturnType<
    typeof getClient
  >)
  expect(await todayRepository.runningTasks()).toEqual([
    {
      id: 'task-a',
      title: 'Дело А',
      date: '2025-01-07',
      main: false, weight:1,
      doneAt: null,
      timerStartedAt: '2025-01-08T11:00:00Z',
      planMin: null,
      factMin: 4,
    },
  ])
  expect(query.not).toHaveBeenCalledWith('timer_started_at', 'is', null)
  expect(query.is.mock.calls).toEqual([
    ['done_at', null],
    ['deleted_at', null],
  ])
})

it('maps SQL unlock_at without deriving it from the scheduled time', async () => {
  const { mapTracker } = await import('./today')
  const tracker = mapTracker({ id: 'pill-a', name: 'Таблетка А', kind: 'check', grp: 'pills', impact: 0, schedule_type: 'daily', starts_on: '2025-01-01', time_of_day: '21:00:00', unlock_at: '19:45:00' })
  expect(tracker.unlockAt).toBe('19:45:00')
  expect(tracker.time).toBe('21:00:00')
})

it.each(['today-v1a', 'tracker-v1a'] as const)('does not execute %s after switching accounts', async module => {
  const rpc = vi.fn()
  const getSession = vi.fn().mockResolvedValue({ data: { session: { user: { id: 'user-b' }, access_token: 'fictional-token-b' } }, error: null })
  vi.mocked(getClient).mockReturnValue({ rpc, auth: { getSession } } as unknown as ReturnType<typeof getClient>)
  const op: WriteOperation = { id: 'op-a', userId: 'user-a', date: '2025-01-08', kind: 'entry', body: {}, eventAt: '2025-01-08T12:00:00Z', module }
  await expect(todayRepository.execute(op)).rejects.toBeInstanceOf(ConnectionError)
  expect(rpc).not.toHaveBeenCalled()
})

it('pins the original token even if the account changes while building a tracker request', async () => {
  let current = { user: { id: 'user-a' }, access_token: 'fictional-token-a' }
  const getSession = vi.fn(async () => ({ data: { session: current }, error: null }))
  const setHeader = vi.fn().mockResolvedValue({ data: {}, error: null })
  const rpc = vi.fn(() => {
    current = { user: { id: 'user-b' }, access_token: 'fictional-token-b' }
    return { setHeader }
  })
  vi.mocked(getClient).mockReturnValue({ rpc, auth: { getSession } } as unknown as ReturnType<typeof getClient>)
  await todayRepository.execute({ id: 'op-a', userId: 'user-a', date: '2025-01-08', kind: 'tracker', body: {}, eventAt: '2025-01-08T12:00:00Z', module: 'tracker-v1a' })
  expect(rpc).toHaveBeenCalledWith('tracker_write', { p_payload: {} })
  expect(setHeader).toHaveBeenCalledWith('Authorization', 'Bearer fictional-token-a')
})
