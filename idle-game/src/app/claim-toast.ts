import { formatInteger,formatNights } from './format-number'
import { economyConfig,sleepStreakReward,cloneState,streakMultiplier,type SaveState,type Claim,type Command,type Claimed } from '../meta'
import { dayOrdinal,type GameDay } from '../core'
export function claimToast(state:SaveState,claims:Claim[],commands:Command[],today:GameDay,wireSchemaVersion:number=state.schemaVersion,paid?:Claimed[]){
 const lines:string[]=[]
 const shownReps=new Set<string>()
 const firstClaim=commands.find(command=>command.type==='CLAIM_SHTAB_DAY')
 const previous=paid??firstClaim?.claimed??[]
 const idealSleepDays=new Set<GameDay>()
 for(const command of commands){
  if(command.type!=='CLAIM_SHTAB_DAY')continue
  const suffix=command.day===today?'':dayOrdinal(today)-dayOrdinal(command.day)===1?' (вчера)':' ('+command.day.slice(8)+'.'+command.day.slice(5,7)+')'
  const has=(prefix:string)=>claims.some(c=>c.day===command.day&&c.key===prefix+':'+command.day)
  for(const [kind,label] of [['barbell','штанга'],['ideal_sleep','идеальный сон'],['main_task','⭐ задача']] as const){
   if(has('chest-'+kind.replaceAll('_','-')))lines.push('Сундук +'+economyConfig.chest.points[kind]+': '+label+suffix)
  }
  // v19 and older in-flight writes can acknowledge chest points without the crystal bonus.
  if(wireSchemaVersion>=20&&has('chest-ideal-sleep')&&!idealSleepDays.has(command.day)){
   idealSleepDays.add(command.day)
   lines.push('Идеальный сон +'+formatInteger(economyConfig.idealSleep.crystals)+' 💎'+suffix)
  }
  for(const [kind,label] of [['pushups','отжимания'],['squats','приседания']] as const){
   const key=kind+':'+command.day
   const earned=claims.filter(claim=>claim.key===key)
   if(!earned.length||shownReps.has(key))continue
   shownReps.add(key)
   const old=Math.max(0,...previous.filter(claim=>claim.key===key).map(claim=>Math.round((claim.ratio??1)*economyConfig.reps.dailyLimit)))
   const next=Math.max(...earned.map(claim=>Math.round((claim.ratio??1)*economyConfig.reps.dailyLimit)))
   if(next>old)lines.push('+'+formatInteger((next-old)*economyConfig.reps.crystalsPerRep)+' 💎 за '+label+suffix)
  }
  const b=economyConfig.barbell,multiplier=streakMultiplier(cloneState(state),'barbell',command.day,b.streakRate,b.streakCap,b.maxGapDays)
  if(has('barbell'))lines.push('+'+formatInteger(Math.floor(economyConfig.barbell.crystals*multiplier))+' 💎 за штангу'+suffix)
  if(has('main-task'))lines.push('+'+formatInteger(economyConfig.mainTask.crystals)+' 💎 за главное дело'+suffix)
  for(const bonus of economyConfig.sleepWeek)if(has('sleep-week-'+bonus.nights))lines.push(formatNights(bonus.nights)+' вовремя на этой неделе: +'+formatInteger(bonus.crystals)+' 💎'+suffix)
  if(has('barbell-pr'))lines.push('+'+formatInteger(Math.floor(economyConfig.barbell.prCrystals*multiplier))+' 💎 за рекорд'+suffix)
  if(has('sleep-streak')){
   const streak=command.feedDay.sleep_streak??0
   lines.push('Идеальный сон '+streak+' дней подряд: +'+formatInteger(sleepStreakReward(streak,economyConfig))+' 💎'+suffix)
  }
 }
 return lines.join(' · ')
}
