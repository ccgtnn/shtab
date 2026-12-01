import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { ConnectionError, todayRepository } from './today'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(() => vi.clearAllMocks())

it('creates inbox tasks directly and retries using the same UUID without overwriting a row', async () => {
  const upsert = vi.fn().mockResolvedValue({ data: null, error: null })
  const from = vi.fn().mockReturnValue({ upsert })
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  const op: WriteOperation = {
    id: 'op-a',
    userId: 'user-a',
    date: '2025-01-08',
    kind: 'task_inbox_create',
    body: { id: 'task-a', title: 'Дело А', plan_min: 20 },
    eventAt: '2025-01-08T12:00:00Z',
    module: 'today-v1a',
  }
  await todayRepository.execute(op)
  await todayRepository.execute(op)
  expect(from).toHaveBeenCalledWith('tasks')
  expect(upsert).toHaveBeenNthCalledWith(
    1,
    { id: 'task-a', title: 'Дело А', plan_min: 20, list: 'inbox', date: null },
    { onConflict: 'id', ignoreDuplicates: true },
  )
  expect(upsert.mock.calls[1]).toEqual(upsert.mock.calls[0])
})

it('preserves offline inbox creation in the existing retry queue', async () => {
  vi.mocked(getClient).mockReturnValue({
    from: () => ({ upsert: async () => ({ error: { message: 'Failed to fetch' } }) }),
  } as unknown as ReturnType<typeof getClient>)
  await expect(
    todayRepository.execute({
      id: 'op-a',
      userId: 'user-a',
      date: '2025-01-08',
      kind: 'task_inbox_create',
      body: { id: 'task-a', title: 'Дело А' },
      eventAt: '2025-01-08T12:00:00Z',
      module: 'today-v1a',
    }),
  ).rejects.toBeInstanceOf(ConnectionError)
})

it('loads running tasks across dates using the session RLS and excludes completed or deleted rows', async () => {
  const result = {
    data: [
      {
        id: 'task-a',
        title: 'Дело А',
        date: '2025-01-07',
        is_main: false,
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
      main: false,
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
