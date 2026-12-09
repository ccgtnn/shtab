import { DEFAULT_SLEEP_TARGETS,nightBedMinute,nightWakeMinute } from '@/shared'
import { getClient } from './client'
import type {
  Action,
  Comparison,
  ComparePeriod,
  DayRatings,
  JsonValue,
  SleepRecord,
  Task,
  RunningTask,
  TodaySnapshot,
  Tracker,
  WriteOperation,
} from './today.models'
export class BackendPendingError extends Error {
  constructor() {
    super('Экран ещё не активирован. Он станет доступен после обновления; ваши записи сохранены.')
  }
}
export class ConnectionError extends Error {
  constructor() {
    super('Нет подключения. Изменения остаются на этом устройстве.')
  }
}
export class PermanentWriteError extends Error {}
// Bind a queued write to the verified session, not the client's mutable current session.
// An expired/revoked token fails recoverably; never substitute another user's token.
export async function writeAuthorization(userId: string): Promise<string> {
  const { data, error } = await getClient().auth.getSession()
  if (error || data.session?.user.id !== userId || !data.session.access_token) throw new ConnectionError()
  return `Bearer ${data.session.access_token}`
}
type RpcName = 'today_snapshot' | 'today_write' | 'ratings_compare' | 'tracker_write'
type RpcResult = { data: unknown; error: { code?: string; message?: string } | null }
interface RpcTransport {
  rpc(
    name: RpcName,
    args: Record<string, JsonValue | undefined>,
  ): PromiseLike<RpcResult> & { setHeader(name: string, value: string): PromiseLike<RpcResult> }
}
// RPC transport stays inside api; runtime responses are checked before reaching modules.
async function rpc(name: RpcName, args: Record<string, JsonValue | undefined>, authorization?: string): Promise<unknown> {
  const transport = getClient() as unknown as RpcTransport
  const request = transport.rpc(name, args)
  const { data, error } = await (authorization ? request.setHeader('Authorization', authorization) : request)
  checkError(error)
  return data
}
function checkError(error: { code?: string; message?: string } | null) {
  if (!error) return
  if (error.code === 'PGRST202' || error.code === '42883') throw new BackendPendingError()
  if (/^(22|23)[0-9A-Z]{3}$/.test(error.code ?? ''))
    throw new PermanentWriteError('Не удалось сохранить данные. Проверьте значения и повторите.')
  if (!error.code || /fetch|network|connection/i.test(error.message ?? ''))
    throw new ConnectionError()
  throw new Error('Сохранение временно недоступно. Изменения остаются на этом устройстве.')
}
export const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('Неверный ответ сервера.')
  return v as Record<string, unknown>
}
const array = (v: unknown): unknown[] => {
  if (!Array.isArray(v)) throw new Error('Неверный список сервера.')
  return v
}
const str = (v: unknown): string => {
  if (typeof v !== 'string') throw new Error('Неверный текст сервера.')
  return v
}
const num = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('Неверное число сервера.')
  return v
}
const nullableNum = (v: unknown) => (v == null ? null : num(v))
const nullableStr = (v: unknown) => (v == null ? null : str(v))
export function mapTracker(value: unknown): Tracker {
  const t = object(value)
  const kind = str(t.kind),
    group = str(t.grp),
    scheduleType = str(t.schedule_type)
  if (
    !['check', 'number', 'scale'].includes(kind) ||
    !['pills', 'habits', 'body', 'symptoms', 'other'].includes(group) ||
    !['daily', 'weekdays', 'weekly', 'interval', 'after_done'].includes(scheduleType)
  )
    throw new Error('Неверный тип трекера.')
  return {
    id: str(t.id),
    name: str(t.name),
    kind: kind as Tracker['kind'],
    group: group as Tracker['group'],
    impact: num(t.impact),
    scheduleType: scheduleType as Tracker['scheduleType'],
    intervalDays: nullableNum(t.interval_days),
    scheduleDays: t.schedule_days == null ? [] : array(t.schedule_days).map(num),
    time: nullableStr(t.time_of_day),
    unlockAt: nullableStr(t.unlock_at),
    unit: nullableStr(t.unit),
    startsOn: str(t.starts_on),
    marked: t.marked === true,
    bool: t.value_bool == null ? null : t.value_bool === true,
    number: nullableNum(t.value_num),
    available: t.is_available !== false,
    note: nullableStr(t.note) ?? '',
  }
}
function mapTask(value: unknown): Task {
  const t = object(value)
  const weight=t.weight==null?1:num(t.weight)
  if(!Number.isInteger(weight)||weight<1||weight>3)throw new Error('Неверный вес дела.')
  return {
    id: str(t.id),
    title: str(t.title),
    main: t.is_main === true,
    weight,
    doneAt: nullableStr(t.done_at),
    timerStartedAt: nullableStr(t.timer_started_at),
    planMin: nullableNum(t.plan_min),
    factMin: nullableNum(t.fact_min),
  }
}
function mapAction(value: unknown): Action {
  const a = object(value)
  if (a.kind !== 'good' && a.kind !== 'bad') throw new Error('Неверный вид действия.')
  return {
    id: str(a.id),
    text: str(a.text),
    kind: a.kind,
    time: str(a.local_time),
    minute: num(a.minute),
  }
}
function mapDay(value: unknown): DayRatings | null {
  if (value == null) return null
  const d = object(value)
  return {
    mood: nullableNum(d.mood),
    energy: nullableNum(d.energy),
    wellbeing: nullableNum(d.wellbeing),
    efficiency: nullableNum(d.efficiency),
    note: nullableStr(d.wellbeing_note) ?? '',
    notes: nullableStr(d.notes) ?? '',
  }
}
export function mapSleep(value: unknown): SleepRecord | null {
  if (value == null) return null
  const s = object(value)
  return {
    id: str(s.id),
    bedMinute: nullableNum(s.bed_minute) ?? nightBedMinute(nullableStr(s.target_bedtime)??DEFAULT_SLEEP_TARGETS.bedtime),
    wakeMinute: nullableNum(s.wake_minute) ?? nightWakeMinute(nullableStr(s.target_wake)??DEFAULT_SLEEP_TARGETS.wake),
    duration: nullableNum(s.duration_minutes),
    score: nullableNum(s.score),
    targetBedtime: nullableStr(s.target_bedtime)??DEFAULT_SLEEP_TARGETS.bedtime,
    targetWake: nullableStr(s.target_wake)??DEFAULT_SLEEP_TARGETS.wake,
    segments: array(s.segments).map((value) => {
      const v = object(value)
      const tone = str(v.tone)
      if (!['green', 'gray', 'red', 'blue'].includes(tone)) throw new Error('Неверный цвет.')
      return { from: num(v.from), to: num(v.to), tone }
    }),
  }
}
export function mapSnapshot(value: unknown): TodaySnapshot {
  const s = object(value),
    settings = object(s.settings),
    rings = object(s.rings)
  return {
    date: str(s.date),
    today: str(s.today),
    serverNow: str(s.server_now),
    localTime: str(s.local_time),
    ratingsAvailable: s.ratings_available === true,
    settings: {
      timezone: str(settings.timezone),
      boundary: num(settings.day_boundary_hour),
      targetBedtime: str(settings.target_bedtime),
      targetWake: nullableStr(settings.target_wake)??DEFAULT_SLEEP_TARGETS.wake,
    },
    day: mapDay(s.day),
    sleep: mapSleep(s.sleep),
    mainTaskDone: s.main_task_done === true,
    rings: {
      tasks: num(rings.tasks),
      sleep: num(rings.sleep),
      pills: num(rings.pills),
      trackers: num(rings.trackers),
    },
    trackers: array(s.trackers).map(mapTracker),
    tasks: array(s.tasks).map(mapTask),
    inbox: array(s.inbox).map(mapTask),
    actions: array(s.actions).map(mapAction),
    actionAxisEnd: num(s.action_axis_end),
  }
}
export const todayRepository = {
  async load(date?: string) {
    return mapSnapshot(await rpc('today_snapshot', date ? { p_date: date } : {}))
  },
  async compare(date: string, period: ComparePeriod): Promise<Comparison> {
    const list = array(await rpc('ratings_compare', { p_date: date, p_period: period }))
    const r = object(list[0])
    return {
      mood: nullableNum(r.mood),
      energy: nullableNum(r.energy),
      wellbeing: nullableNum(r.wellbeing),
      efficiency: nullableNum(r.efficiency),
      bedtime: nullableNum(r.bedtime_minutes),
    }
  },
  async runningTasks(): Promise<RunningTask[]> {
    const { data, error } = await getClient()
      .from('tasks')
      .select('*')
      .not('timer_started_at', 'is', null)
      .is('done_at', null)
      .is('deleted_at', null)
      .order('timer_started_at')
    checkError(error)
    return (data ?? []).map((task) => ({ ...mapTask(task), date: nullableStr(task.date) }))
  },
  async execute(op: WriteOperation) {
    const authorization = await writeAuthorization(op.userId)
    if (op.module === 'tracker-v1a') return rpc('tracker_write', { p_payload: op.body }, authorization)
    return rpc('today_write', {
      p_date: op.date,
      p_kind: op.kind,
      p_payload: op.body,
      p_idempotency_key: op.id,
      p_event_at: op.eventAt,
    }, authorization)
  },
  async trackers(): Promise<Tracker[]> {
    const { data, error } = await getClient()
      .from('trackers')
      .select('*')
      .is('archived_at', null)
      .order('sort_order')
      .order('created_at')
    if (error) throw new Error('Не удалось загрузить трекеры.')
    return (data ?? []).map(mapTracker)
  },
}
