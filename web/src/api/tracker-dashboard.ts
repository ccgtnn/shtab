import { getClient } from './client'
import { BackendPendingError, object } from './today'
import type { Discipline, TrackerCell, TrackerStats, TrackerState } from './tracker-dashboard.models'
const num = (v: unknown): number => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Неверное число трекера.'); return v }
const nullableNum = (v: unknown) => v == null ? null : num(v)
const str = (v: unknown): string => { if (typeof v !== 'string') throw new Error('Неверные данные трекера.'); return v }
const list = (v: unknown): unknown[] => { if (!Array.isArray(v)) throw new Error('Неверный список трекеров.'); return v }
function check(error: { code?: string } | null) {
  if (!error) return
  if (error.code === 'PGRST202' || error.code === '42883') throw new BackendPendingError()
  throw new Error('Не удалось загрузить трекеры. Проверьте подключение.')
}
export const trackerDashboardRepository = {
  async discipline(days: 7 | 30): Promise<Discipline> {
    const { data, error } = await getClient().rpc('discipline_score', { p_days: days }); check(error)
    const d = object(data)
    if (d.days !== 7 && d.days !== 30) throw new Error('Неверный период дисциплины.')
    return { score: nullableNum(d.score), helpfulRatio: nullableNum(d.helpful_ratio), harmfulRatio: nullableNum(d.harmful_ratio), days: d.days }
  },
  async stats(from: string, to: string): Promise<TrackerStats[]> {
    const { data, error } = await getClient().rpc('tracker_stats', { p_from: from, p_to: to }); check(error)
    return list(data).map(value => {
      const t = object(value), group = str(t.grp), kind = str(t.kind)
      if (!['pills','habits','body','symptoms','other'].includes(group) || !['check','number','scale'].includes(kind)) throw new Error('Неверный вид трекера.')
      return { id: str(t.id), name: str(t.name), group: group as TrackerStats['group'], kind: kind as TrackerStats['kind'], impact: num(t.impact),
        dueDays: num(t.due_days), doneDays: num(t.done_days), missedDays: num(t.missed_days), unmarkedDays: num(t.unmarked_days),
        currentStreak: nullableNum(t.current_streak), bestStreak: nullableNum(t.best_streak) }
    })
  },
  async grid(tracker: string, from: string, to: string): Promise<TrackerCell[]> {
    const [grid, entries] = await Promise.all([
      getClient().rpc('tracker_grid', { p_tracker: tracker, p_from: from, p_to: to }),
      getClient().from('tracker_entries').select('id,date').eq('tracker_id', tracker).gte('date', from).lte('date', to).is('deleted_at', null),
    ])
    check(grid.error); check(entries.error)
    const ids = new Map((entries.data ?? []).map(entry => [entry.date, entry.id]))
    const data = grid.data
    return list(data).map(value => {
      const c = object(value), state = str(c.state)
      if (!['done','missed','unmarked','not_due','future'].includes(state)) throw new Error('Неверное состояние трекера.')
      if (c.value_bool != null && typeof c.value_bool !== 'boolean') throw new Error('Неверная отметка.')
      return { date: str(c.date), due: c.due === true, state: state as TrackerState, bool: c.value_bool == null ? null : c.value_bool === true, number: nullableNum(c.value_num), note: c.note == null ? '' : str(c.note), entryId: state === 'future' ? undefined : ids.get(str(c.date)) }
    })
  },
}
