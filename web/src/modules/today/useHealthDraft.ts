import { computed, reactive, ref, type Ref } from 'vue'
import type { JsonValue, TodaySnapshot } from '@/api'
import { draftsFor,DEFAULT_SLEEP_TARGETS,nightBedMinute,nightWakeMinute,notifySleepChanged } from '@/shared'

type Body = Record<string, JsonValue | undefined>
type Part = 'sleep' | 'day'
type Rating = 'mood' | 'energy' | 'wellbeing' | 'efficiency'
type DayField = Rating | 'wellbeing_note'
const ratings = ['mood', 'energy', 'wellbeing', 'efficiency'] as const
const isBody = (value: unknown): value is Body =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const same = (a: Body, b: Body) =>
  Object.keys(a).length === Object.keys(b).length &&
  Object.entries(a).every(([key, value]) => value === b[key])
export const hasSavedRatings = (data: TodaySnapshot) =>
  ratings.some((field) => data.day?.[field] != null)
export const hasSavedHealth = (data: TodaySnapshot) =>
  !!data.sleep || hasSavedRatings(data) || !!data.day?.note

export function useHealthDraft(
  snapshot: Ref<TodaySnapshot | null>,
  userId: Ref<string>,
  write: (kind: string, body: Body, date: string) => Promise<boolean>,
  pending: Ref<boolean>,
) {
  const health = reactive({
    bedMinute: nightBedMinute(snapshot.value?.settings.targetBedtime??DEFAULT_SLEEP_TARGETS.bedtime),
    wakeMinute: nightWakeMinute(snapshot.value?.settings.targetWake??DEFAULT_SLEEP_TARGETS.wake),
    mood: 5,
    energy: 5,
    wellbeing: 5,
    efficiency: 5,
    note: '',
  })
  const sleep = ref<Body | null>(null),
    day = ref<Body | null>(null),
    symptoms = ref<Record<string, boolean>>({}),
    saving = ref(false)
  const dirty = computed(
    () => !!sleep.value || !!day.value || Object.keys(symptoms.value).length > 0,
  )
  const revisions = new Map<string, number>()
  const key = (date: string, part: string) => `today:${date}:${part}`
  const serverDay = (data: TodaySnapshot): Body => ({
    mood: data.day?.mood ?? null,
    energy: data.day?.energy ?? null,
    wellbeing: data.day?.wellbeing ?? null,
    efficiency: data.day?.efficiency ?? null,
    wellbeing_note: data.day?.note ?? '',
  })
  function persist(date: string, part: string, body: Body | null) {
    const id = key(date, part)
    if (body && Object.keys(body).length) draftsFor(userId.value).save(id, body)
    else draftsFor(userId.value).remove(id)
  }
  function hydrate(data: TodaySnapshot) {
    const store = draftsFor(userId.value)
    let sleepDraft = store.read(key(data.date, 'sleep'), isBody)
    let dayDraft = store.read(key(data.date, 'day'), isBody)
    if (
      !pending.value &&
      !saving.value &&
      sleepDraft &&
      data.sleep &&
      sleepDraft.bed_minute === data.sleep.bedMinute &&
      sleepDraft.wake_minute === data.sleep.wakeMinute
    ) {
      persist(data.date, 'sleep', null)
      sleepDraft = null
    }
    if (dayDraft) {
      dayDraft = { ...serverDay(data), ...dayDraft }
      if (!pending.value && !saving.value && data.day && same(dayDraft, serverDay(data))) {
        persist(data.date, 'day', null)
        dayDraft = null
      }
    }
    const symptomDraft = store.read(key(data.date, 'symptoms'), isBody) ?? {}
    const remaining: Record<string, boolean> = {}
    for (const [id, value] of Object.entries(symptomDraft)) {
      const saved = data.trackers.find((t) => t.id === id)
      if (
        typeof value === 'boolean' &&
        (pending.value || saving.value || !saved || value !== (saved.bool ?? false))
      )
        remaining[id] = value
    }
    if (Object.keys(symptomDraft).length) persist(data.date, 'symptoms', remaining)
    sleep.value = sleepDraft
    day.value = dayDraft
    symptoms.value = remaining
    health.bedMinute =
      typeof sleepDraft?.bed_minute === 'number'
        ? sleepDraft.bed_minute
        : (data.sleep?.bedMinute ?? nightBedMinute(data.settings.targetBedtime))
    health.wakeMinute =
      typeof sleepDraft?.wake_minute === 'number'
        ? sleepDraft.wake_minute
        : (data.sleep?.wakeMinute ?? nightWakeMinute(data.settings.targetWake??DEFAULT_SLEEP_TARGETS.wake))
    for (const field of ratings)
      health[field] =
        typeof dayDraft?.[field] === 'number'
          ? (dayDraft[field] as number)
          : (data.day?.[field] ?? 5)
    health.note =
      typeof dayDraft?.wellbeing_note === 'string'
        ? dayDraft.wellbeing_note
        : (data.day?.note ?? '')
  }
  function remember(part: Part, field?: DayField) {
    const data = snapshot.value
    if (!data || !userId.value) return
    let body: Body
    if (part === 'sleep') body = { bed_minute: health.bedMinute, wake_minute: health.wakeMinute }
    else {
      body = { ...(day.value ?? serverDay(data)) }
      if (field) body[field] = field === 'wellbeing_note' ? health.note : health[field]
      else {
        for (const rating of ratings) body[rating] = health[rating]
        body.wellbeing_note = health.note
      }
    }
    const unchanged =
      !saving.value &&
      !pending.value &&
      (part === 'sleep'
        ? !!data.sleep &&
          body.bed_minute === data.sleep.bedMinute &&
          body.wake_minute === data.sleep.wakeMinute
        : same(body, serverDay(data)))
    const id = key(data.date, part)
    revisions.set(id, (revisions.get(id) ?? 0) + 1)
    persist(data.date, part, unchanged ? null : body)
    if (part === 'sleep') sleep.value = unchanged ? null : body
    else day.value = unchanged ? null : body
  }
  function rememberSymptom(id: string, value: boolean) {
    const data = snapshot.value
    if (!data || !userId.value || !data.trackers.some((t) => t.id === id && t.group === 'symptoms'))
      return
    const next = { ...symptoms.value },
      saved = data.trackers.find((t) => t.id === id)?.bool ?? false
    if (value === saved && !saving.value && !pending.value) delete next[id]
    else next[id] = value
    const revisionKey = key(data.date, `symptom:${id}`)
    revisions.set(revisionKey, (revisions.get(revisionKey) ?? 0) + 1)
    symptoms.value = next
    persist(data.date, 'symptoms', next)
  }
  async function save(): Promise<{ ok: boolean; message?: string }> {
    const data = snapshot.value
    if (!data || !userId.value || saving.value) return { ok: false }
    const date = data.date
    if (!dirty.value && !hasSavedHealth(data)) {
      remember('sleep')
      if (data.ratingsAvailable) remember('day')
    }
    if (day.value && !data.ratingsAvailable)
      return { ok: false, message: 'Оценки откроются в 19:00. Черновик сохранён.' }
    const jobs: {
      kind: string
      body: Body
      part: string
      revision: number | undefined
      tracker?: string
    }[] = []
    for (const part of ['sleep', 'day'] as const) {
      const body = part === 'sleep' ? sleep.value : day.value
      if (body)
        jobs.push({ kind: part, body: { ...body }, part, revision: revisions.get(key(date, part)) })
    }
    for (const [id, value] of Object.entries(symptoms.value))
      jobs.push({
        kind: 'entry',
        body: { tracker_id: id, value_bool: value },
        part: `symptom:${id}`,
        tracker: id,
        revision: revisions.get(key(date, `symptom:${id}`)),
      })
    saving.value = true
    let ok = true,sleepChanged=false
    try {
      for (const job of jobs) {
        const saved = await write(job.kind, job.body, date)
        ok = saved && ok
        if(saved&&job.part==='sleep')sleepChanged=true
        if (saved && revisions.get(key(date, job.part)) === job.revision) {
          if (job.tracker) {
            const current = draftsFor(userId.value).read(key(date, 'symptoms'), isBody) ?? {}
            if (current[job.tracker] === job.body.value_bool) {
              delete current[job.tracker]
              persist(date, 'symptoms', current)
            }
          } else {
            const current = draftsFor(userId.value).read(key(date, job.part), isBody)
            if (current && same(current, job.body)) persist(date, job.part, null)
          }
          if (snapshot.value?.date === date) hydrate(snapshot.value)
        }
      }
      if(sleepChanged)notifySleepChanged()
      return { ok }
    } finally {
      saving.value = false
      if (snapshot.value?.date === date) hydrate(snapshot.value)
    }
  }
  function discard() {
    const data = snapshot.value
    if (!data || !userId.value || saving.value) return
    for (const part of ['sleep', 'day', 'symptoms']) persist(data.date, part, null)
    hydrate(data)
  }
  return { health, dirty, saving, symptoms, hydrate, remember, rememberSymptom, save, discard }
}
