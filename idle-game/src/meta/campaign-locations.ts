// Approved chapter table: docs/v02-crew-campaign.md.
export const locations = [
  {"id":"aurora-harbor","name":"Пристань Авроры","story":"светлая гавань Федерации, первый налёт рейдеров","bossName":"Капитан рейдеров"},
  {"id":"khara-canyons","name":"Песчаные каньоны Кхары","story":"пустыня, место крушения разведчика, ищем чёрный ящик","bossName":"Песчаный голем"},
  {"id":"selva-moon","name":"Ледяная луна Сельвы","story":"замёрзшая база, куда ведёт сигнал","bossName":"Ледяная королева-киборг"},
  {"id":"verdana-jungle","name":"Джунгли Верданы","story":"живая планета, отравленная Разломом","bossName":"Хищный цветок-гигант"},
  {"id":"ferros-forges","name":"Кузни Ферроса","story":"вулканический мир, родина Кузни, укрепляем корабль","bossName":"Заводской титан"},
  {"id":"aqua-city","name":"Затонувший город Аквы","story":"океан и руины цивилизации, однажды закрывшей Разлом","bossName":"Страж руин"},
  {"id":"nebula-observatory","name":"Обсерватория Туманности","story":"храм псиоников на парящих скалах, расшифровка знаний","bossName":"Обезумевший оракул"},
  {"id":"nocturne","name":"Мёртвый мир Ноктюрн","story":"планета, уже поглощённая Разломом","bossName":"Тень павшего героя"},
  {"id":"raider-citadel","name":"Цитадель рейдеров","story":"их база на краю Разлома","bossName":"Королева Бездны"},
  {"id":"rift-heart","name":"Сердце Разлома","story":"финал акта","bossName":"Пожиратель"},
] as const
export function chapterLocation(chapter:number){
  const loop=Math.floor((chapter-1)/locations.length)
  const loc=locations[(chapter-1)%locations.length]!
  return {...loc,chapter,loop,name:loc.name+(loop?' — Эхо Разлома':''),hue:(loop*35)%360,bossId:loc.id}
}
