import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { mapOverviewDay, overviewRepository } from './overview'
import { BackendPendingError, mapSnapshot, todayRepository } from './today'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(() => { vi.clearAllMocks(); vi.restoreAllMocks() })

it('loads arbitrary-range SQL averages, sleep metrics and independent counts', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null, data: { mood: 6, energy: null, wellbeing: 4.5, efficiency: 8, bedtime_minutes: 15, sleep_score: 7.8, sleep_minutes: 450, counts: { mood: 2, energy: 0, wellbeing: 1, efficiency: 2, bedtime_minutes: 3, sleep_score: 2, sleep_minutes: 2 } } })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  expect(await overviewRepository.averages('2025-01-01','2025-03-31')).toMatchObject({ mood: 6, sleepScore: 7.8, sleepMinutes: 450, bedtime: 15, counts: { mood: 2, energy: 0, sleepScore: 2 } })
  expect(rpc).toHaveBeenCalledWith('overview_stats', { p_from: '2025-01-01', p_to: '2025-03-31' })
})

it('maps the existing SQL weight response and preserves unavailable forecasts', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null, data: { tracker_id: 'tracker-a', target_weight: 80, points: [{ date: '2025-01-01', value: 90 }], trend_kg_per_week: null, forecast_date: null } })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  expect(await overviewRepository.weight('2025-01-01', '2025-01-07')).toMatchObject({ target: 80, trendKgPerWeek: null, forecastDate: null })
  expect(rpc).toHaveBeenCalledWith('weight_overview', { p_from: '2025-01-01', p_to: '2025-01-07' })
})
it('preserves both regression endpoints from SQL without reconstructing an intercept', async () => {
  const rpc = vi.fn().mockResolvedValue({ error:null, data:{ tracker_id:'tracker-a', target_weight:80, points:[], trend_kg_per_week:-1, forecast_date:'2025-03-12', trend_line:{ from:{ date:'2025-01-01', value:90.5 }, to:{ date:'2025-01-08', value:89.5 } } } })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  expect((await overviewRepository.weight('2025-01-01','2025-01-08')).trendLine).toEqual({ from:{ date:'2025-01-01', value:90.5 }, to:{ date:'2025-01-08', value:89.5 } })
})

it('maps empty nullable RPC values without turning missing scores into zero', () => {
  const day = mapOverviewDay({ date: '2025-01-07', has_notes: null, mood: null, sleep_score: null })
  expect(day.mood).toBeNull()
  expect(day.sleepScore).toBeNull()
  expect(day.rings.tasks).toBeNull()
  expect(day.hasNotes).toBe(false)
  expect(() => mapOverviewDay({ date: '2025-01-07', sleep_score: '7' })).toThrow()
})

it('requests the visible range through overview_days and preserves server scores', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: [{ date: '2025-01-07', sleep_score: 0, has_notes: true, ring_tasks: 0.75 }], error: null })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  const result = await overviewRepository.days('2025-01-01', '2025-01-31')
  expect(rpc).toHaveBeenCalledWith('overview_days', { p_from: '2025-01-01', p_to: '2025-01-31' })
  expect(result[0]).toMatchObject({ sleepScore: 0, hasNotes: true, rings: { tasks: 0.75 } })
  rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } })
  await expect(overviewRepository.days('2025-01-01', '2025-01-31')).rejects.toBeInstanceOf(BackendPendingError)
})

it('keeps both day notes and tracker entry notes from today_snapshot', () => {
  const result = mapSnapshot({ date: '2025-01-07', today: '2025-01-08', server_now: '2025-01-08T12:00:00Z', local_time: '12:00:00',
    settings: { timezone: 'UTC', day_boundary_hour: 4, target_bedtime: '23:00' },
    rings: { tasks: 0, sleep: 0, pills: 0, trackers: 0 },
    day: { notes: 'Заметка А\nСтрока Б', wellbeing_note: 'Комментарий В' }, sleep: null,
    trackers: [{ id: 'tracker-a', name: 'Привычка А', kind: 'check', grp: 'other', impact: -1, schedule_type: 'daily', starts_on: '2025-01-01', marked: true, value_bool: true, note: 'Отметка Г' }],
    tasks: [], inbox: [], actions: [], action_axis_end: 1680,
  })
  expect(result.day?.notes).toBe('Заметка А\nСтрока Б')
  expect(result.day?.note).toBe('Комментарий В')
  expect(result.trackers[0]?.note).toBe('Отметка Г')
})

it('reads all saved day marks even when a tracker is no longer due or active', async () => {
  const snapshot = mapSnapshot({ date: '2025-01-07', today: '2025-01-08', server_now: '2025-01-08T12:00:00Z', local_time: '12:00:00',
    settings: { timezone: 'UTC', day_boundary_hour: 4, target_bedtime: '23:00' },
    rings: { tasks: 0, sleep: 0, pills: 0, trackers: 0 }, day: null, sleep: null, trackers: [], tasks: [], inbox: [], actions: [], action_axis_end: 1680 })
  vi.spyOn(todayRepository, 'load').mockResolvedValue(snapshot)
  const query = { select: vi.fn(), eq: vi.fn(), is: vi.fn(), order: vi.fn().mockResolvedValue({ error: null, data: [{ value_bool: true, value_num: null, note: 'Заметка отметки А', tracker: { id: 'tracker-a', name: 'Привычка А', kind: 'check', grp: 'other', impact: -1, schedule_type: 'weekly', starts_on: '2025-01-01', archived_at: '2025-02-01' } }] }) }
  query.select.mockReturnValue(query); query.eq.mockReturnValue(query); query.is.mockReturnValue(query)
  const from = vi.fn().mockReturnValue(query)
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  const result = await overviewRepository.day('2025-01-07')
  expect(from).toHaveBeenCalledWith('tracker_entries')
  expect(query.eq).toHaveBeenCalledWith('date', '2025-01-07')
  expect(query.is).toHaveBeenCalledWith('deleted_at', null)
  expect(result.trackers).toHaveLength(1)
  expect(result.trackers[0]).toMatchObject({ impact: -1, marked: true, bool: true, note: 'Заметка отметки А' })
})

it('requests sleep as one bounded RPC and maps server segments without day snapshots', async () => {
  const rpc = vi.fn().mockResolvedValue({ error: null, data: [{ date: '2025-01-07', sleep: { id: 'sleep-a', bed_minute: 1395, wake_minute: 1875, duration_minutes: 480, segments: [{ from: 1395, to: 1875, tone: 'green' }] } }] })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  const result = await overviewRepository.sleep('2025-01-01', '2025-01-14')
  expect(rpc).toHaveBeenCalledExactlyOnceWith('overview_sleep', { p_from: '2025-01-01', p_to: '2025-01-14' })
  expect(result.get('2025-01-07')).toEqual({ id: 'sleep-a', bedMinute: 1395, wakeMinute: 1875, duration: 480, score:null,targetBedtime:'23:00',targetWake:'09:00', segments: [{ from: 1395, to: 1875, tone: 'green' }] })
  expect(result.has('2025-01-08')).toBe(false)
})
