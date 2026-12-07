// Chapter locations and boss art IDs from docs/story.md.
export const locations = [
  {"id":"aurora-harbor","bossArtId":"raider-captain","portraitCrop":{"cx":0.52,"cy":0.16,"size":0.32},"name":"Пристань Авроры","bossName":"Капитан рейдеров"},
  {"id":"khara-canyons","bossArtId":"sand-golem","portraitCrop":{"cx":0.46,"cy":0.23,"size":0.25},"name":"Песчаные каньоны Кхары","bossName":"Песчаный голем"},
  {"id":"selva-moon","bossArtId":"ice-queen","portraitCrop":{"cx":0.52,"cy":0.26,"size":0.33},"name":"Ледяная луна Сельвы","bossName":"Ледяная королева-киборг"},
  {"id":"verdana-jungle","bossArtId":"giant-flower","portraitCrop":{"cx":0.53,"cy":0.31,"size":0.54},"name":"Джунгли Верданы","bossName":"Хищный цветок-гигант"},
  {"id":"ferros-forges","bossArtId":"factory-titan","portraitCrop":{"cx":0.46,"cy":0.29,"size":0.28},"name":"Кузни Ферроса","bossName":"Заводской титан"},
  {"id":"aqua-city","bossArtId":"ruin-guardian","portraitCrop":{"cx":0.51,"cy":0.245,"size":0.28},"name":"Затонувший город Аквы","bossName":"Страж руин"},
  {"id":"nebula-observatory","bossArtId":"mad-oracle","portraitCrop":{"cx":0.51,"cy":0.23,"size":0.32},"name":"Обсерватория Туманности","bossName":"Обезумевший оракул"},
  {"id":"nocturne","bossArtId":"fallen-shadow","portraitCrop":{"cx":0.5,"cy":0.18,"size":0.32},"name":"Мёртвый мир Ноктюрн","bossName":"Тень павшего героя"},
  {"id":"raider-citadel","bossArtId":"abyss-queen","portraitCrop":{"cx":0.51,"cy":0.25,"size":0.29},"name":"Цитадель рейдеров","bossName":"Королева Бездны"},
  {"id":"rift-heart","bossArtId":"devourer","portraitCrop":{"cx":0.5,"cy":0.34,"size":0.72},"name":"Сердце Разлома","bossName":"Пожиратель"},
  {"id":"liara-spires","bossArtId":"crystal-colossus","portraitCrop":{"cx":0.39,"cy":0.335,"size":0.42},"name":"Кристальные шпили Лиары","bossName":"Кристальный колосс"},
  {"id":"eira-gardens","bossArtId":"storm-serpent","portraitCrop":{"cx":0.37,"cy":0.245,"size":0.45},"name":"Парящие сады Эйры","bossName":"Штормовой змей"},
  {"id":"ignis-volcanoes","bossArtId":"magma-dragon","portraitCrop":{"cx":0.5,"cy":0.25,"size":0.42},"name":"Вулканы Игниса","bossName":"Магмовый дракон"},
  {"id":"mycela-forest","bossArtId":"spore-queen","portraitCrop":{"cx":0.51,"cy":0.24,"size":0.39},"name":"Грибной лес Мицелы","bossName":"Королева спор"},
  {"id":"chronos-city","bossArtId":"clockmaker","portraitCrop":{"cx":0.49,"cy":0.22,"size":0.36},"name":"Город-механизм Хронос","bossName":"Часовщик"},
  {"id":"vell-marsh","bossArtId":"marsh-witch","portraitCrop":{"cx":0.455,"cy":0.27,"size":0.36},"name":"Туманные топи Велла","bossName":"Болотная ведьма"},
  {"id":"architects-library","bossArtId":"archive-keeper","portraitCrop":{"cx":0.5,"cy":0.25,"size":0.37},"name":"Библиотека Зодчих","bossName":"Хранитель архива"},
  {"id":"ship-graveyard","bossArtId":"ghost-captain","portraitCrop":{"cx":0.5,"cy":0.2,"size":0.36},"name":"Кладбище кораблей","bossName":"Капитан-призрак"},
  {"id":"mirror-world","bossArtId":"dark-reflection","portraitCrop":{"cx":0.505,"cy":0.19,"size":0.33},"name":"Зеркальный мир","bossName":"Тёмное отражение"},
  {"id":"architects-prison","bossArtId":"nameless","portraitCrop":{"cx":0.5,"cy":0.18,"size":0.36},"name":"Темница Зодчих","bossName":"Безымянный"},
] as const
export const actTwoLocations=locations.slice(10)
export function chapterLocation(chapter:number){
  const loop=Math.floor((chapter-1)/locations.length)
  const loc=locations[(chapter-1)%locations.length]!
  return {...loc,chapter,loop,name:loc.name+(loop?' — Эхо Разлома':''),hue:(loop*35)%360,bossId:loc.id}
}

// Saved battle bossId remains the location ID; resolve the asset separately.
export function bossArtId(bossId:string|undefined):string|undefined{
  return locations.find(loc=>loc.id===bossId)?.bossArtId
}
