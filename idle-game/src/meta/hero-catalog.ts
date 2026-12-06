import type { HeroIdentity } from '../core'

// Source: idle-game/docs/v02-crew-campaign.md, «Героини».
export const heroCatalog: readonly HeroIdentity[] = [
  {id:"lyra",name:"Лира",faction:"aurora",role:"support",rarity:"SSR",skillText:"Ульта: щит всему отряду + снятие одного дебаффа"},
  {id:"seira",name:"Сэйра",faction:"aurora",role:"tank",rarity:"SR",skillText:"Принимает на себя урон по самой слабой союзнице"},
  {id:"mia",name:"Мия",faction:"aurora",role:"shooter",rarity:"R",skillText:"Каждый 3-й выстрел ослепляет цель"},
  {id:"nox",name:"Нокс",faction:"abyss",role:"mage",rarity:"SSR",skillText:"Метка пустоты: урон по помеченным растёт, взрыв при смерти цели"},
  {id:"vale",name:"Вейл",faction:"abyss",role:"fighter",rarity:"SR",skillText:"Кража здоровья, растёт при низком HP"},
  {id:"tara",name:"Тара",faction:"abyss",role:"shooter",rarity:"R",skillText:"Яд, складывается до 5 раз"},
  {id:"airi",name:"Айри",faction:"forge",role:"shooter",rarity:"SSR",skillText:"Ставит турель, которая стреляет вместе с ней"},
  {id:"gretta",name:"Гретта",faction:"forge",role:"tank",rarity:"SR",skillText:"Броня, отражение части урона ближнему бою"},
  {id:"pix",name:"Пикс",faction:"forge",role:"support",rarity:"R",skillText:"Ремонт-дрон лечит союзницу с наименьшим HP"},
  {id:"selena",name:"Селена",faction:"nebula",role:"mage",rarity:"SSR",skillText:"Ульта: оглушение всех врагов на 2 с"},
  {id:"echo",name:"Эхо",faction:"nebula",role:"fighter",rarity:"SR",skillText:"Копирует последний бафф врага на себя"},
  {id:"runa",name:"Руна",faction:"nebula",role:"support",rarity:"R",skillText:"Дарит союзнице энергию для ульты"},
]
