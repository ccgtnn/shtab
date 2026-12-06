import { computed, reactive, ref, type Ref } from 'vue'
import type { JsonValue, RunningTask, Task, TodaySnapshot } from '@/api'

type TaskContext = {
  snapshot: Ref<TodaySnapshot | null>
  selectedDate: Ref<string>
  loading: Ref<boolean>
  pending: Ref<boolean>
  write: (kind: string, body: Record<string, JsonValue | undefined>, date: string) => Promise<boolean>
  load: (date?: string) => Promise<void>
}

export function useTodayTasks({ snapshot, selectedDate, loading, pending, write, load }: TaskContext) {
  const timersReady = ref(false)
  const taskOverrides = reactive(new Map<string, Partial<Task>>())
  const taskRevisions = new Map<string, number>()
  const displayTasks = computed(() =>
    (snapshot.value?.tasks ?? []).map((task) => ({ ...task, ...taskOverrides.get(task.id) })),
  )
  const runningTasks = ref<RunningTask[]>([])
  const activeTimer = computed(() => {
    const all = new Map(runningTasks.value.map((task) => [task.id, task]))
    for (const task of [...(snapshot.value?.tasks ?? []), ...(snapshot.value?.inbox ?? [])]) {
      if (task.timerStartedAt && !task.doneAt && !all.has(task.id))
        all.set(task.id, { ...task, date: snapshot.value?.date ?? null })
    }
    for (const [id, override] of taskOverrides) {
      if (override.timerStartedAt === null || override.doneAt) all.delete(id)
      else if (override.timerStartedAt) {
        const current = snapshot.value?.tasks.find((task) => task.id === id)
        const original =
          all.get(id) ?? (current ? { ...current, date: selectedDate.value } : undefined)
        if (original) all.set(id, { ...original, ...override })
      }
    }
    return [...all.values()].find((task) => task.timerStartedAt && !task.doneAt) ?? null
  })
  async function taskCommand(
    id: string,
    command: string,
    done?: boolean,
    date = selectedDate.value,
  ) {
    if (command === 'task_start' && (!timersReady.value || activeTimer.value)) return

    const revision = (taskRevisions.get(id) ?? 0) + 1
    taskRevisions.set(id, revision)
    const local = { ...taskOverrides.get(id) }
    if (command === 'task_start')
      local.timerStartedAt = local.timerStartedAt ?? new Date().toISOString()
    if (command === 'task_stop' || command === 'task_delete') local.timerStartedAt = null
    if (command === 'task_done') {
      local.doneAt = done ? new Date().toISOString() : null
      local.timerStartedAt = null
    }
    taskOverrides.set(id, local)
    const saved = await write(command, { id, ...(done == null ? {} : { done }) }, date)
    if (saved && (command === 'task_stop' || command === 'task_done' || command === 'task_delete'))
      runningTasks.value = runningTasks.value.filter((task) => task.id !== id)
    if (saved && date !== selectedDate.value && !loading.value) await load(selectedDate.value)
    if (taskRevisions.get(id) === revision && (saved || !pending.value)) taskOverrides.delete(id)
  }
  function hydrate(active: RunningTask[]) {
    runningTasks.value = active
    timersReady.value = true
  }
  function clearOverrides() {
    taskOverrides.clear()
  }
  return { displayTasks, activeTimer, timersReady, taskCommand, hydrate, clearOverrides }
}
