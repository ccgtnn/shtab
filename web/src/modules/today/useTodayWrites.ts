import type { Ref } from 'vue'
import { writeService,type JsonValue,type WriteOperation } from '@/api'
type Context={
  userId:Ref<string>;selectedDate:Ref<string>;saving:Ref<number>;error:Ref<string>;pending:Ref<boolean>
  isDisposed:()=>boolean;refreshAfterWrite:()=>Promise<void>
}
export function useTodayWrites({userId,selectedDate,saving,error,pending,isDisposed,refreshAfterWrite}:Context){
  function operation(kind: string, body: Record<string, JsonValue | undefined>, date: string): WriteOperation {
    return {
      id: crypto.randomUUID(),
      userId: userId.value,
      date,
      kind,
      body,
      eventAt: new Date().toISOString(),
      module: 'today-v1a',
    }
  }
  async function write(
    kind: string,
    body: Record<string, JsonValue | undefined>,
    date = selectedDate.value,
  ): Promise<boolean> {
    if (isDisposed() || !date || !userId.value) return false
    return submit(operation(kind, body, date))
  }
  async function submit(op: WriteOperation): Promise<boolean> {
    saving.value++
    error.value = ''
    try {
      const result = await writeService.submit(op)
      if (isDisposed()) return !result.pending
      pending.value = result.pending
      if (!result.pending) await refreshAfterWrite()
      return !result.pending
    } catch (cause) {
      if (!isDisposed()) error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return false
    } finally {
      saving.value--
    }
  }
  return {operation,write,submit}
}
