import { ref } from 'vue'
// In-memory invalidation only; never stores health data or sends writes.
export const sleepRevision=ref(0)
export const notifySleepChanged=()=>{sleepRevision.value++}
export const DEFAULT_SLEEP_TARGETS={bedtime:'23:00',wake:'09:00'} as const
export function clockMinutes(value:string):number {
  const [h=0,m=0,s=0]=value.split(':').map(Number)
  return h*60+m+s/60
}
export const nightBedMinute=(value:string)=>clockMinutes(value)+(clockMinutes(value)<720?1440:0)
export const nightWakeMinute=(value:string)=>clockMinutes(value)+1440
