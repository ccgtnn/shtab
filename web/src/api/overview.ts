import { getClient } from './client'
import { BackendPendingError, mapSleep, mapTracker, object, todayRepository } from './today'
import type { OverviewDay, OverviewStats, WeightOverview } from './overview.models'

const numeric = (value: unknown): number | null => {
  if (value == null) return null
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('Неверные данные обзора.')
  return value
}
const text = (value: unknown): string => {
  if (typeof value !== 'string') throw new Error('Неверные данные обзора.')
  return value
}
const optionalText = (value: unknown) => value == null ? null : text(value)
const point = (value: unknown) => {
  const p = object(value), number = numeric(p.value)
  if (number == null) throw new Error('Неверная точка тренда.')
  return { date: text(p.date), value: number }
}
function list(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw new Error('Неверный ответ обзора.')
  return value
}
function check(error: { code?: string } | null) {
  if (!error) return
  if (error.code === 'PGRST202' || error.code === '42883') throw new BackendPendingError()
  throw new Error('Не удалось загрузить обзор. Проверьте подключение и повторите.')
}
export function mapOverviewDay(value: unknown): OverviewDay {
  const d = object(value)
  return {
    date: text(d.date), mood: numeric(d.mood), energy: numeric(d.energy),
    wellbeing: numeric(d.wellbeing), efficiency: numeric(d.efficiency), hasNotes: d.has_notes === true,
    bedLocal: optionalText(d.bed_local), wakeLocal: optionalText(d.wake_local),
    sleepMinutes: numeric(d.sleep_minutes), sleepScore: numeric(d.sleep_score),
    rings: { tasks: numeric(d.ring_tasks), sleep: numeric(d.ring_sleep), pills: numeric(d.ring_pills), trackers: numeric(d.ring_trackers) },
    actionsGood: numeric(d.actions_good), actionsBad: numeric(d.actions_bad),
  }
}
export const overviewRepository = {
  async weight(from: string, to: string): Promise<WeightOverview> {
    const { data, error } = await getClient().rpc('weight_overview', { p_from: from, p_to: to })
    check(error)
    const value = object(data), target = numeric(value.target_weight)
    if (target == null) throw new Error('Неверная цель веса.')
    return { trackerId: optionalText(value.tracker_id), target,
      points: list(value.points).map(point => {
        const p = object(point), value = numeric(p.value)
        if (value == null) throw new Error('Неверная точка веса.')
        return { date: text(p.date), value }
      }), trendKgPerWeek: numeric(value.trend_kg_per_week), forecastDate: optionalText(value.forecast_date),
      trendLine: value.trend_line == null ? null : { from: point(object(value.trend_line).from), to: point(object(value.trend_line).to) } }
  },
  async averages(from: string, to: string): Promise<OverviewStats> {
    const { data, error } = await getClient().rpc('overview_stats', { p_from: from, p_to: to })
    check(error)
    const value = object(data), counts = object(value.counts)
    const count = (key: string) => {
      const n = numeric(counts[key])
      if (n == null || n < 0 || !Number.isInteger(n)) throw new Error('Неверное число дней.')
      return n
    }
    return { mood: numeric(value.mood), energy: numeric(value.energy), wellbeing: numeric(value.wellbeing),
      efficiency: numeric(value.efficiency), bedtime: numeric(value.bedtime_minutes),
      sleepScore: numeric(value.sleep_score), sleepMinutes: numeric(value.sleep_minutes),
      counts: { mood: count('mood'), energy: count('energy'), wellbeing: count('wellbeing'), efficiency: count('efficiency'),
        sleepScore: count('sleep_score'), sleepMinutes: count('sleep_minutes'), bedtime: count('bedtime_minutes') } }
  },
  async sleep(from: string, to: string) {
    const { data, error } = await getClient().rpc('overview_sleep', { p_from: from, p_to: to })
    check(error)
    return new Map(list(data).map(row => {
      const value = object(row)
      return [text(value.date), mapSleep(value.sleep)] as const
    }))
  },
  async clock(): Promise<{ today: string }> {
    const { data, error } = await getClient().rpc('shtab_clock')
    check(error)
    return { today: text(object(list(data)[0]).today) }
  },
  async days(from: string, to: string): Promise<OverviewDay[]> {
    const { data, error } = await getClient().rpc('overview_days', { p_from: from, p_to: to })
    check(error)
    return list(data).map(mapOverviewDay)
  },
  async day(date: string) {
    // Snapshot's due list omits archived or rescheduled trackers. Read all saved marks
    // as well so historical values/notes remain visible. Both queries retain RLS.
    const [snapshot, entries] = await Promise.all([
      todayRepository.load(date),
      getClient().from('tracker_entries')
        .select('*, tracker:trackers!tracker_entries_tracker_id_fkey(*)')
        .eq('date', date).is('deleted_at', null).order('created_at'),
    ])
    check(entries.error)
    const trackers = (entries.data ?? []).map(entry => mapTracker({
      ...object(entry.tracker), marked: true, value_bool: entry.value_bool,
      value_num: entry.value_num, note: entry.note,
    }))
    return { ...snapshot, trackers }
  },
}
