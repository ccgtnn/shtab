import { getClient } from './client'
import { overviewRepository } from './overview'
import type { OverviewDay } from './overview.models'
import { shiftIsoDate } from '@/shared'

export async function loadSleepHistory(today:string):Promise<OverviewDay[]> {
  // Owner-only RLS applies; find the bound without downloading raw sleep rows.
  const {data,error}=await getClient().from('sleep').select('date').eq('is_main',true)
    .is('deleted_at',null).lte('date',today).order('date',{ascending:true}).limit(1)
  if(error)throw new Error('Не удалось загрузить сон. Повторите.')
  const first=data?.[0]?.date
  if(!first)return []
  const rows:OverviewDay[]=[]
  for(let from=first;from<=today;){
    const to=[shiftIsoDate(from,399),today].sort()[0]!
    rows.push(...await overviewRepository.days(from,to))
    from=shiftIsoDate(to,1)
  }
  return rows
}
