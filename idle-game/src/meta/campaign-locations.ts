// Approved chapter table: docs/v02-crew-campaign.md.
export const locations = [
  {"id":"aurora-harbor","bossArtId":"raider-captain","portraitCrop":{"cx":0.52,"cy":0.16,"size":0.32},"name":"Пристань Авроры","story":"светлая гавань Федерации, первый налёт рейдеров","bossName":"Капитан рейдеров"},
  {"id":"khara-canyons","bossArtId":"sand-golem","portraitCrop":{"cx":0.46,"cy":0.23,"size":0.25},"name":"Песчаные каньоны Кхары","story":"пустыня, место крушения разведчика, ищем чёрный ящик","bossName":"Песчаный голем"},
  {"id":"selva-moon","bossArtId":"ice-queen","portraitCrop":{"cx":0.52,"cy":0.26,"size":0.33},"name":"Ледяная луна Сельвы","story":"замёрзшая база, куда ведёт сигнал","bossName":"Ледяная королева-киборг"},
  {"id":"verdana-jungle","bossArtId":"giant-flower","portraitCrop":{"cx":0.53,"cy":0.31,"size":0.54},"name":"Джунгли Верданы","story":"живая планета, отравленная Разломом","bossName":"Хищный цветок-гигант"},
  {"id":"ferros-forges","bossArtId":"factory-titan","portraitCrop":{"cx":0.46,"cy":0.29,"size":0.28},"name":"Кузни Ферроса","story":"вулканический мир, родина Кузни, укрепляем корабль","bossName":"Заводской титан"},
  {"id":"aqua-city","bossArtId":"ruin-guardian","portraitCrop":{"cx":0.51,"cy":0.245,"size":0.28},"name":"Затонувший город Аквы","story":"океан и руины цивилизации, однажды закрывшей Разлом","bossName":"Страж руин"},
  {"id":"nebula-observatory","bossArtId":"mad-oracle","portraitCrop":{"cx":0.51,"cy":0.23,"size":0.32},"name":"Обсерватория Туманности","story":"храм псиоников на парящих скалах, расшифровка знаний","bossName":"Обезумевший оракул"},
  {"id":"nocturne","bossArtId":"fallen-shadow","portraitCrop":{"cx":0.5,"cy":0.18,"size":0.32},"name":"Мёртвый мир Ноктюрн","story":"планета, уже поглощённая Разломом","bossName":"Тень павшего героя"},
  {"id":"raider-citadel","bossArtId":"abyss-queen","portraitCrop":{"cx":0.51,"cy":0.25,"size":0.29},"name":"Цитадель рейдеров","story":"их база на краю Разлома","bossName":"Королева Бездны"},
  {"id":"rift-heart","bossArtId":"devourer","portraitCrop":{"cx":0.5,"cy":0.34,"size":0.72},"name":"Сердце Разлома","story":"финал акта","bossName":"Пожиратель"},
] as const
export function chapterLocation(chapter:number){
  const loop=Math.floor((chapter-1)/locations.length)
  const loc=locations[(chapter-1)%locations.length]!
  return {...loc,chapter,loop,name:loc.name+(loop?' — Эхо Разлома':''),hue:(loop*35)%360,bossId:loc.id}
}

// Saved battle bossId remains the location ID; resolve the asset separately.
export function bossArtId(bossId:string|undefined):string|undefined{
  return locations.find(loc=>loc.id===bossId)?.bossArtId
}
