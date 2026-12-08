import { sleepRevision } from '@/shared'
import { computed, onBeforeUnmount, onMounted, reactive, ref,watch } from 'vue'
import {
  authRepository,
  writeService,
  type TodaySnapshot,
} from '@/api'
import { hasSavedHealth, useHealthDraft } from './useHealthDraft'
import { useTodayTasks } from './useTodayTasks'
import { useTodayDay } from './useTodayDay'
import { useTodayWrites } from './useTodayWrites'
import { useTodayInbox } from './useTodayInbox'
export function useToday(requestedDate?: () => string | undefined) {
  const snapshot = ref<TodaySnapshot | null>(null)
  const selectedDate = ref(''),
    userId = ref(''),
    error = ref(''),
    backendPending = ref(false),
    loading = ref(true),
    saving = ref(0),
    pending = ref(false),
    expanded = ref(true)
  const healthDraft = useHealthDraft(snapshot, userId, (...args):Promise<boolean>=>write(...args), pending)
  const health = healthDraft.health
  const tasks = useTodayTasks({ snapshot, selectedDate, pending, write:(...args):Promise<boolean>=>write(...args) })
  const entryOverrides = reactive(new Map<string, { bool?: boolean; number?: number }>())
  let interval: ReturnType<typeof globalThis.setInterval> | undefined, disposed = false
  const {operation,write,submit}=useTodayWrites({userId,selectedDate,saving,error,pending,isDisposed:()=>disposed,refreshAfterWrite:():Promise<void>=>day.refreshAfterWrite()})
  const {inbox,inboxUndo,removeInbox,undoInboxRemoval,reconcile}=useTodayInbox({snapshot,selectedDate,userId,pending,error,isDisposed:()=>disposed,operation,submit})
  const day=useTodayDay({snapshot,selectedDate,userId,error,backendPending,loading,expanded,healthDraft,tasks,reconcileInbox:reconcile,clearEntries:()=>entryOverrides.clear(),requestedDate})
  const {gameStatus,comparison,period,load,selectDate,navigate}=day
  const status = computed(() =>
    backendPending.value
      ? 'pending'
      : saving.value || healthDraft.saving.value
        ? 'saving'
        : healthDraft.dirty.value
          ? 'draft'
          : error.value
            ? 'error'
            : pending.value
              ? 'offline'
              : 'saved',
  )
  async function saveHealth() {
    if (healthDraft.saving.value) return
    const date = selectedDate.value
    const result = await healthDraft.save()
    if (result.message) error.value = result.message
    if (!result.ok && !error.value && !pending.value)
      error.value = 'Часть изменений не сохранена. Черновик сохранён.'
    if (
      date === selectedDate.value &&
      result.ok &&
      !healthDraft.dirty.value &&
      !error.value &&
      !pending.value
    )
      expanded.value = false
  }
  function cancelHealth() {
    if (healthDraft.saving.value || !snapshot.value) return
    healthDraft.discard()
    expanded.value = !hasSavedHealth(snapshot.value)
    error.value = ''
  }
  async function setEntry(trackerId: string, value: boolean | number) {
    entryOverrides.set(trackerId, typeof value === 'boolean' ? { bool: value } : { number: value })
    const override = entryOverrides.get(trackerId)
    const saved = await write('entry', {
      tracker_id: trackerId,
      ...(typeof value === 'boolean' ? { value_bool: value } : { value_num: value }),
    })
    if (saved && entryOverrides.get(trackerId) === override) entryOverrides.delete(trackerId)
  }
  async function reconnect() {
    if (!userId.value) return
    try {
      const result = await writeService.flush(userId.value)
      pending.value = result.pending
      if (!result.pending) {
        if (!saving.value && !loading.value) {
          entryOverrides.clear()
          tasks.clearOverrides()
          await load(selectedDate.value || undefined)
        }
      }
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Проверьте «Ещё → Неотправленные записи».'
    } catch {
      pending.value = true
    }
  }
  async function initialize() {
    try {
      const session = await authRepository.session()
      if (!session) return
      userId.value = session.userId
      const result = await writeService.flush(userId.value)
      pending.value = result.pending
      await load(requestedDate?.(), true)
      if (result.errors.size)
        error.value = 'Не удалось отправить часть записей. Проверьте «Ещё → Неотправленные записи».'
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить день.'
      loading.value = false
    }
  }
  async function retry() {
    if (!userId.value) await initialize()
    else await reconnect()
  }
  watch(sleepRevision,()=>{if(userId.value&&snapshot.value)void load(selectedDate.value)})
  onMounted(() => {
    void initialize()
    globalThis.addEventListener('online', retry)
    interval = globalThis.setInterval(() => {
      if (
        globalThis.document.visibilityState === 'visible' &&
        !saving.value &&
        !healthDraft.saving.value
      )
        void retry()
    }, 60000)
  })
  onBeforeUnmount(() => {
    disposed = true
    day.dispose()
    if (interval) globalThis.clearInterval(interval)
    globalThis.removeEventListener('online', retry)
  })
  return {
    snapshot,
    gameStatus,
    comparison,
    period,
    selectedDate,
    userId,
    error,
    backendPending,
    loading,
    saving,
    pending,
    expanded,
    health,
    healthDirty: healthDraft.dirty,
    healthSaving: healthDraft.saving,
    symptomDraft: healthDraft.symptoms,
    rememberHealth: healthDraft.remember,
    rememberSymptom: healthDraft.rememberSymptom,
    entryOverrides,
    inbox,
    inboxUndo,
    removeInbox,
    undoInboxRemoval,
    displayTasks: tasks.displayTasks,
    activeTimer: tasks.activeTimer,
    timersReady: tasks.timersReady,
    taskCommand: tasks.taskCommand,
    status,
    load,
    write,
    saveHealth,
    cancelHealth,
    navigate,
    selectDate,
    setEntry,
    reconnect,
    retry,
  }
}
