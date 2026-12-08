import { notifySleepChanged } from '@/shared'
import { getClient } from './client'
export async function ensureSettings(userId: string): Promise<void> {
  const { error } = await getClient()
    .from('settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (error) throw new Error('Не удалось подготовить настройки. Проверьте подключение.')
}

export interface SleepTargets { bedtime:string; wake:string }
export async function loadSleepTargets(userId:string):Promise<SleepTargets> {
  const {data,error}=await getClient().from('settings').select('target_bedtime,target_wake').eq('user_id',userId).single()
  if(error||!data)throw new Error('Не удалось загрузить цели сна.')
  return {bedtime:data.target_bedtime.slice(0,5),wake:data.target_wake.slice(0,5)}
}
export async function saveSleepTargets(userId:string,targets:SleepTargets):Promise<void> {
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(targets.bedtime)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(targets.wake))
    throw new Error('Укажите время в формате ЧЧ:ММ.')
  const {data,error}=await getClient().from('settings').update({target_bedtime:targets.bedtime,target_wake:targets.wake})
    .eq('user_id',userId).select('user_id').single()
  if(error||!data)throw new Error('Не удалось сохранить цели сна. Проверьте подключение.')
  notifySleepChanged()
}
