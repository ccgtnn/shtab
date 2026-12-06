import { computed,reactive,type Ref } from 'vue'
import { authRepository,type TodaySnapshot,type WriteOperation,type JsonValue } from '@/api'
type Context={
  snapshot:Ref<TodaySnapshot|null>;selectedDate:Ref<string>;userId:Ref<string>;pending:Ref<boolean>;error:Ref<string>
  isDisposed:()=>boolean
  operation:(kind:string,body:Record<string,JsonValue|undefined>,date:string)=>WriteOperation
  submit:(op:WriteOperation)=>Promise<boolean>
}
export function useTodayInbox({snapshot,selectedDate,userId,pending,error,isDisposed,operation,submit}:Context){
  const inboxRemovals = reactive(new Map<string, 'undo' | 'sending' | 'queued'>())
  const inboxTimers = new Map<string, ReturnType<typeof globalThis.setTimeout>>()
  const inbox = computed(() => (snapshot.value?.inbox ?? []).filter(task => !inboxRemovals.has(task.id)))
  const inboxUndo = computed(() => (snapshot.value?.inbox ?? []).filter(task => inboxRemovals.get(task.id) === 'undo'))
  function removeInbox(id: string) {
    if (isDisposed() || !selectedDate.value || !userId.value || !inbox.value.some(task => task.id === id)) return
    const op = operation('task_delete', { id }, selectedDate.value)
    inboxRemovals.set(id, 'undo')
    inboxTimers.set(id, globalThis.setTimeout(async () => {
      inboxTimers.delete(id)
      inboxRemovals.set(id, 'sending')
      // Closing the sheet does not cancel the timer. After route exit, check
      // the original account again before handing the operation to the queue.
      if (isDisposed()) {
        try {
          if ((await authRepository.session())?.userId === op.userId) await submit(op)
        } catch { /* No active view or verified session. */ }
        return
      }
      const saved = await submit(op)
      if (!saved && pending.value && !error.value) inboxRemovals.set(id, 'queued')
      else inboxRemovals.delete(id)
    }, 4000))
  }
  function undoInboxRemoval(id: string) {
    const timer = inboxTimers.get(id)
    if (timer === undefined) return
    globalThis.clearTimeout(timer)
    inboxTimers.delete(id)
    inboxRemovals.delete(id)
  }
  function reconcile(data:TodaySnapshot){
    for (const [id, state] of inboxRemovals) {
      if (state === 'queued' && (!pending.value || !data.inbox.some(task => task.id === id))) inboxRemovals.delete(id)
    }
  }
  return {inbox,inboxUndo,removeInbox,undoInboxRemoval,reconcile}
}
