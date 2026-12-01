import { afterEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { trackerDashboardRepository } from './tracker-dashboard'
import { todayRepository } from './today'
vi.mock('./client', () => ({ getClient: vi.fn() }))
afterEach(() => vi.clearAllMocks())
it('maps SQL score zero and neutral/null streaks without recomputing them', async () => {
  const rpc = vi.fn().mockResolvedValueOnce({ error:null, data:{ score:0, helpful_ratio:0, harmful_ratio:0.5, days:7 } }).mockResolvedValueOnce({ error:null, data:[{ id:'tracker-a', name:'Привычка А', grp:'other', kind:'number', impact:0, due_days:7, done_days:3, missed_days:0, unmarked_days:4, current_streak:null, best_streak:null }] })
  vi.mocked(getClient).mockReturnValue({ rpc } as unknown as ReturnType<typeof getClient>)
  expect(await trackerDashboardRepository.discipline(7)).toEqual({ score:0, helpfulRatio:0, harmfulRatio:0.5, days:7 })
  expect((await trackerDashboardRepository.stats('2025-01-01','2025-01-07'))[0]).toMatchObject({ currentStreak:null, bestStreak:null, dueDays:7 })
  expect(rpc).toHaveBeenLastCalledWith('tracker_stats',{ p_from:'2025-01-01', p_to:'2025-01-07' })
})
it('keeps all five grid states and zero numeric values, rejecting unknown states', async () => {
  const states = ['done','missed','unmarked','not_due','future']
  const rpc = vi.fn().mockResolvedValue({ error:null, data:states.map(state => ({ date:'2025-01-01', due:state !== 'not_due', state, value_bool:state === 'missed' ? false : null, value_num:state === 'done' ? 0 : null, note:'Заметка А' })) })
  const query = { select:vi.fn(), eq:vi.fn(), gte:vi.fn(), lte:vi.fn(), is:vi.fn().mockResolvedValue({ error:null, data:[{ id:'entry-a', date:'2025-01-01' }] }) }
  for (const method of ['select','eq','gte','lte'] as const) query[method].mockReturnValue(query)
  vi.mocked(getClient).mockReturnValue({ rpc, from:() => query } as unknown as ReturnType<typeof getClient>)
  const rows = await trackerDashboardRepository.grid('tracker-a','2025-01-01','2025-01-07')
  expect(rows.map(row => row.state)).toEqual(states)
  expect(rows[0]?.number).toBe(0)
  rpc.mockResolvedValue({ error:null, data:[{ state:'unknown' }] })
  await expect(trackerDashboardRepository.grid('tracker-a','2025-01-01','2025-01-07')).rejects.toThrow('состояние')
})
it('clears only the selected active entry using a retry-stable soft-delete timestamp', async () => {
  const query = { update:vi.fn(), eq:vi.fn(), is:vi.fn().mockResolvedValue({ data:null, error:null }) }
  query.update.mockReturnValue(query); query.eq.mockReturnValue(query)
  const from = vi.fn().mockReturnValue(query)
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  const op = { id:'op-a', userId:'user-a', date:'2025-01-07', kind:'entry_clear', body:{ id:'entry-a', tracker_id:'tracker-a' }, eventAt:'2025-01-08T12:00:00Z', module:'today-v1a' as const }
  await todayRepository.execute(op); await todayRepository.execute(op)
  expect(from).toHaveBeenCalledWith('tracker_entries')
  expect(query.update).toHaveBeenNthCalledWith(1,{ deleted_at:op.eventAt })
  expect(query.update).toHaveBeenNthCalledWith(2,{ deleted_at:op.eventAt })
  expect(query.eq).toHaveBeenCalledWith('tracker_id','tracker-a')
  expect(query.eq).toHaveBeenCalledWith('id','entry-a')
  expect(query.eq).toHaveBeenCalledWith('date','2025-01-07')
  expect(query.is).toHaveBeenCalledWith('deleted_at',null)
})
