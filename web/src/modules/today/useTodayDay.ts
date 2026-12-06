import { ref,watch,type Ref } from 'vue'
import { todayRepository,gameStatusRepository,BackendPendingError,type TodaySnapshot,type GameStatus,type Comparison,type ComparePeriod } from '@/api'
import { shiftIsoDate as shiftDate } from '@/shared'
import { hasSavedHealth,type useHealthDraft } from './useHealthDraft'
import type { useTodayTasks } from './useTodayTasks'

type Context = {
  snapshot:Ref<TodaySnapshot|null>; selectedDate:Ref<string>; userId:Ref<string>
  error:Ref<string>; backendPending:Ref<boolean>; loading:Ref<boolean>; expanded:Ref<boolean>
  healthDraft:ReturnType<typeof useHealthDraft>; tasks:ReturnType<typeof useTodayTasks>
  reconcileInbox:(data:TodaySnapshot)=>void; clearEntries:()=>void
  requestedDate?:()=>string|undefined
}
export function useTodayDay({snapshot,selectedDate,userId,error,backendPending,loading,expanded,healthDraft,tasks,reconcileInbox,clearEntries,requestedDate}:Context) {
  const comparison=ref<Comparison|null>(null),period=ref<ComparePeriod>('week'),gameStatus=ref<GameStatus|null>(null)
  let generation=0,compareGeneration=0,disposed=false
  let navigationLoad:Promise<void>|undefined
  let refreshTail=Promise.resolve()
  async function compare() {
    if (!snapshot.value) return
    const id = ++compareGeneration,
      date = selectedDate.value,
      chosen = period.value
    try {
      const result = await todayRepository.compare(date, chosen)
      if (!disposed && id === compareGeneration) comparison.value = result
    } catch {
      if (id === compareGeneration) comparison.value = null
    }
  }
  async function loadGameStatus(id:number) {
    try {
      const result=await gameStatusRepository.load(userId.value)
      if(!disposed&&id===generation)gameStatus.value=result
    }catch{
      if(!disposed&&id===generation)gameStatus.value=null
    }
  }
  async function load(date?: string, initial = false) {
    const id = ++generation
    compareGeneration++
    if (initial) loading.value = true
    void loadGameStatus(id)
    try {
      const [data, active] = await Promise.all([
        todayRepository.load(date),
        todayRepository.runningTasks(),
      ])
      if (disposed || id !== generation) return
      if (data.date > data.today) return await load(undefined, initial)
      snapshot.value = data
      reconcileInbox(data)
      tasks.hydrate(active)
      selectedDate.value = data.date
      backendPending.value = false
      error.value = ''
      healthDraft.hydrate(data)
      if (initial) expanded.value = !hasSavedHealth(data)
      void compare()
    } catch (cause) {
      if (disposed || id !== generation) return
      backendPending.value = cause instanceof BackendPendingError
      error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить день.'
    } finally {
      if (id === generation) loading.value = false
    }
  }
  function refreshAfterWrite(): Promise<void> {
    // A later successful write must get a fresh snapshot even when an earlier
    // write has already started loading one. Never replace a date navigation.
    const refresh = refreshTail.then(async () => {
      while (navigationLoad) await navigationLoad
      if (!disposed && selectedDate.value) await load(selectedDate.value)
    })
    refreshTail = refresh
    return refresh
  }
  async function selectDate(next: string) {
    if (!snapshot.value || loading.value || next > snapshot.value.today) return
    clearEntries()
    const request = load(next, true)
    navigationLoad = request
    try { await request }
    finally { if (navigationLoad === request) navigationLoad = undefined }
  }
  async function navigate(amount: number) {
    if (selectedDate.value) await selectDate(shiftDate(selectedDate.value, amount))
  }
  function dispose(){disposed=true;generation++;compareGeneration++}
  watch(period,compare)
  if(requestedDate)watch(requestedDate,date=>{
    if(date&&snapshot.value&&date!==selectedDate.value)void selectDate(date)
  })
  return {comparison,period,gameStatus,load,selectDate,navigate,refreshAfterWrite,dispose}
}
