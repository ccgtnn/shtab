// IDs approved in the PR 4 task. Russian display labels are provisional:
// the referenced designer chapter/boss table was not present in the repository.
export const locations = [
  {id:'aurora-harbor',name:'Гавань Авроры'},
  {id:'khara-canyons',name:'Каньоны Хары'},
  {id:'selva-moon',name:'Луна Сельва'},
  {id:'verdana-jungle',name:'Джунгли Верданы'},
  {id:'ferros-forges',name:'Кузни Ферроса'},
  {id:'aqua-city',name:'Аква-сити'},
  {id:'nebula-observatory',name:'Обсерватория Туманности'},
  {id:'nocturne',name:'Ноктюрн'},
  {id:'raider-citadel',name:'Цитадель рейдеров'},
  {id:'rift-heart',name:'Сердце Разлома'},
] as const
export function chapterLocation(chapter:number){
  const loop=Math.floor((chapter-1)/locations.length)
  const loc=locations[(chapter-1)%locations.length]!
  return {...loc,chapter,loop,name:loc.name+(loop?' — Эхо Разлома':''),hue:(loop*35)%360,bossId:loc.id,bossName:'Босс: '+loc.name}
}
