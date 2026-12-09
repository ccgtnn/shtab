import { dayOrdinal } from '../../core'
import { heroCatalog, itemDefinition, type RewardLogEntry, type RewardLogItem } from '../../meta'
export type RewardFilter='all'|'life'|'game'
const titles:Record<string,string>={'new-year-tree':'Новогодняя ёлка',sleep:'Подъём',bedtime:'Отбой','ideal-sleep':'Идеальная ночь','sleep-week':'Неделя сна',barbell:'Штанга','barbell-pr':'Рекорд', 'tasks-weight':'Дела','main-task':'Главное дело',habits:'Привычки',pushups:'Отжимания',squats:'Приседания','brain-training':'Тренировка мозга',campaign:'Бои кампании',tower:'Башня',afk:'Пассивный доход','daily-login':'Ежедневный вход','safe-interest':'Проценты сейфа',gifts:'Подарки',items:'Предметы','ssr-chest':'Сундук SSR',advent:'Адвент',cabins:'Каютные просьбы',summon:'Призыв','faction-chest-buy':'Фракционный сундук','bonus-board':'Бонусный бой','shard-buy':'Обмен осколков',dismantle:'Разбор снаряжения'}
const life=new Set(['sleep','bedtime','ideal-sleep','sleep-week','barbell','barbell-pr','main-task','tasks-weight','habits','pushups','squats','safe-interest','cabins'])
export const rewardTitle=(source:string)=>titles[source]??'Другое'
export function historyDays(log:RewardLogEntry[],filter:RewardFilter) {
  const rows=log.filter(row=>filter==='all'||(filter==='life')===life.has(row.source)).sort((a,b)=>b.day.localeCompare(a.day)||b.lastAtMs-a.lastAtMs)
  const days=new Map<string,{day:string;crystals:number;rows:RewardLogEntry[]}>()
  for(const row of rows){
    const group=days.get(row.day)??{day:row.day,crystals:0,rows:[]}
    group.crystals+=row.amounts.crystals;group.rows.push(row);days.set(row.day,group)
  }
  return [...days.values()]
}
export function historyDayTitle(day:string,today:string) {
  const delta=dayOrdinal(today)-dayOrdinal(day)
  return delta===0?'Сегодня':delta===1?'Вчера':new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'))
}
export function rewardItemTitle(item:RewardLogItem) {
  if(item.kind==='hero')return heroCatalog.find(hero=>hero.id===item.id)?.name??'Героиня'
  if(item.kind==='equipment'){
    const [rarity,slot]=item.id.split(':')
    const slots:Record<string,string>={weapon:'Оружие',armor:'Броня',shield:'Щит',booster:'Усилитель'}
    const rarities:Record<string,string>={common:'обычное',rare:'редкое',epic:'эпическое',legendary:'легендарное',mythic:'мифическое'}
    return (slots[slot??'']??'Снаряжение')+' · '+(rarities[rarity??'']??'особое')
  }
  if(item.id==='shards')return 'Осколки героинь'
  if(item.id==='equipment-xp')return 'Опыт снаряжения'
  return itemDefinition(item.id)?.name??'Предмет'
}

export function rewardFactTitle(row:RewardLogEntry) {
  if(!row.factDay||row.factDay===row.day)return ''
  if(dayOrdinal(row.day)-dayOrdinal(row.factDay)===1)return 'за вчера'
  return 'за '+new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'}).format(new Date(row.factDay+'T00:00:00Z'))
}
