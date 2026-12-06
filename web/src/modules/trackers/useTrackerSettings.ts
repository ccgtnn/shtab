import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import {
  authRepository,
  todayRepository,
  writeService,
  type Tracker,
  type WriteOperation,
} from '@/api'
import { draftsFor } from '@/shared'
import { trackerForm } from './forms'
const initial = () => ({
  id: crypto.randomUUID(),
  name: '',
  kind: 'check' as Tracker['kind'],
  group: 'habits' as Tracker['group'],
  impact: 1,
  scheduleType: 'daily' as Tracker['scheduleType'],
  scheduleDays: [] as number[],
  intervalDays: 3,
  time: '',
  unit: '',
  startsOn: '',
})
export type TrackerSettingsForm=ReturnType<typeof initial>
export function useTrackerSettings(){
  const trackers = ref<Tracker[]>([]),
    userId = ref(''),
    today = ref(''),
    error = ref(''),
    notice = ref(''),
    open = ref(false),
    busy = ref(false)
  const draftKey = ref('tracker:new')
  const form = ref(initial())
  async function load() {
    try {
      const session = await authRepository.session()
      if (!session) return
      userId.value = session.userId
      const result = await writeService.flush(userId.value)
      notice.value = result.pending
        ? 'Есть записи на устройстве, ожидающие отправки.'
        : result.errors.size
          ? 'Часть записей не отправлена. Проверьте «Ещё → Неотправленные записи».'
          : ''
      trackers.value = await todayRepository.trackers()
      try {
        today.value = (await todayRepository.load()).today
      } catch {
        /* SQL may still be on review. The tracker list remains readable. */
      }
    } catch {
      error.value = 'Не удалось загрузить трекеры. Проверьте подключение.'
    }
  }
  function edit(tracker?: Tracker) {
    draftKey.value = tracker ? `tracker:${tracker.id}` : 'tracker:new'
    Object.assign(
      form.value,
      initial(),
      tracker
        ? {
            id: tracker.id,
            name: tracker.name,
            kind: tracker.kind,
            group: tracker.group,
            impact: tracker.impact,
            scheduleType: tracker.scheduleType,
            scheduleDays: [...tracker.scheduleDays],
            intervalDays: tracker.intervalDays ?? 3,
            time: tracker.time?.slice(0, 5) ?? '',
            unit: tracker.unit ?? '',
            startsOn: tracker.startsOn,
          }
        : { startsOn: today.value },
    )
    const saved = userId.value
      ? draftsFor(userId.value).read(
          draftKey.value,
          (v): v is Record<string, unknown> => !!v && typeof v === 'object',
        )
      : null
    if (saved) Object.assign(form.value, saved)
    error.value = ''
    open.value = true
  }
  watch(
    form,
    () => {
      if (open.value && userId.value) draftsFor(userId.value).save(draftKey.value, form.value)
    },
    { deep: true },
  )
  function dayToggle(day: number) {
    form.value.scheduleDays = form.value.scheduleDays.includes(day)
      ? form.value.scheduleDays.filter((d) => d !== day)
      : [...form.value.scheduleDays, day]
  }
  async function send(body: WriteOperation['body']) {
    const op: WriteOperation = {
      id: crypto.randomUUID(),
      userId: userId.value,
      date: today.value || form.value.startsOn,
      kind: 'tracker',
      body,
      eventAt: new Date().toISOString(),
      module: 'tracker-v1a',
    }
    const result = await writeService.submit(op)
    notice.value = result.pending
      ? 'Изменения сохранены на устройстве. Отправлю после обновления базы или восстановления связи.'
      : ''
    return !result.pending
  }
  async function save() {
    const result = trackerForm.safeParse(form.value)
    if (!result.success) {
      error.value = result.error.issues[0]?.message ?? 'Проверьте поля'
      return
    }
    busy.value = true
    error.value = ''
    try {
      const v = result.data
      const confirmed = await send({
        id: form.value.id,
        name: v.name,
        kind: v.kind,
        grp: v.group,
        impact: v.impact,
        schedule_type: v.scheduleType,
        schedule_days: ['weekdays', 'weekly'].includes(v.scheduleType) ? v.scheduleDays : [],
        interval_days: ['interval', 'after_done'].includes(v.scheduleType) ? v.intervalDays : null,
        time_of_day: v.time || null,
        unit: v.unit || null,
        starts_on: v.startsOn,
      })
      if (confirmed) {
        draftsFor(userId.value).remove(draftKey.value)
        open.value = false
        await load()
      }
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить'
    } finally {
      busy.value = false
    }
  }
  async function archive(tracker: Tracker) {
    busy.value = true
    error.value = ''
    try {
      if (await send({ id: tracker.id, command: 'archive' })) await load()
    } catch {
      error.value = 'Не удалось отправить трекер в архив.'
    } finally {
      busy.value = false
    }
  }
  onMounted(() => {
    void load()
    globalThis.addEventListener('online', load)
  })
  onBeforeUnmount(() => globalThis.removeEventListener('online', load))
  return {trackers,error,notice,open,busy,form,edit,dayToggle,save,archive}
}
