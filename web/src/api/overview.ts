import { getClient } from './client'
import { BackendPendingError, mapTracker, object, todayRepository } from './today'
import type { OverviewDay } from './overview.models'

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
