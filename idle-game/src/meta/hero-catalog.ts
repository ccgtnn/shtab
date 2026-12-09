import type { HeroIdentity } from '../core'
import { beyondHeroes } from './beyond'
import { heroSkills } from './hero-skills'
import { upcomingSkills } from './upcoming-skills'

// Source: idle-game/docs/v02-crew-campaign.md, «Героини».
export const heroCatalog: readonly HeroIdentity[] = [
  {id:"lyra",name:"Лира",faction:"aurora",role:"support",rarity:"SSR",skillText:"Ульта: щит всему отряду + снятие одного дебаффа",portraitCrop:{cx:0.47,cy:0.21,size:0.30},skills:heroSkills.lyra!.skills,skillDetails:heroSkills.lyra!.text},
  {id:"seira",name:"Сэйра",faction:"aurora",role:"tank",rarity:"SR",skillText:"Принимает на себя урон по самой слабой союзнице",portraitCrop:{cx:0.47,cy:0.18,size:0.30},skills:heroSkills.seira!.skills,skillDetails:heroSkills.seira!.text},
  {id:"mia",name:"Мия",faction:"aurora",role:"shooter",rarity:"R",skillText:"Каждый 3-й выстрел ослепляет цель",portraitCrop:{cx:0.55,cy:0.29,size:0.30},skills:heroSkills.mia!.skills,skillDetails:heroSkills.mia!.text},
  {id:"nox",name:"Нокс",faction:"abyss",role:"mage",rarity:"SSR",skillText:"Метка пустоты: урон по помеченным растёт, взрыв при смерти цели",portraitCrop:{cx:0.47,cy:0.21,size:0.28},skills:heroSkills.nox!.skills,skillDetails:heroSkills.nox!.text},
  {id:"vale",name:"Вейл",faction:"abyss",role:"fighter",rarity:"SR",skillText:"Кража здоровья, растёт при низком HP",portraitCrop:{cx:0.58,cy:0.30,size:0.28},skills:heroSkills.vale!.skills,skillDetails:heroSkills.vale!.text},
  {id:"tara",name:"Тара",faction:"abyss",role:"shooter",rarity:"R",skillText:"Яд, складывается до 5 раз",portraitCrop:{cx:0.44,cy:0.25,size:0.30},skills:heroSkills.tara!.skills,skillDetails:heroSkills.tara!.text},
  {id:"airi",name:"Айри",faction:"forge",role:"shooter",rarity:"SSR",skillText:"Ставит турель, которая стреляет вместе с ней",portraitCrop:{cx:0.47,cy:0.25,size:0.28},skills:heroSkills.airi!.skills,skillDetails:heroSkills.airi!.text},
  {id:"gretta",name:"Гретта",faction:"forge",role:"tank",rarity:"SR",skillText:"Броня, отражение части урона ближнему бою",portraitCrop:{cx:0.46,cy:0.27,size:0.22},skills:heroSkills.gretta!.skills,skillDetails:heroSkills.gretta!.text},
  {id:"pix",name:"Пикс",faction:"forge",role:"support",rarity:"R",skillText:"Ремонт-дрон лечит союзницу с наименьшим HP",portraitCrop:{cx:0.46,cy:0.30,size:0.26},skills:heroSkills.pix!.skills,skillDetails:heroSkills.pix!.text},
  {id:"selena",name:"Селена",faction:"nebula",role:"mage",rarity:"SSR",skillText:"Ульта: оглушение всех врагов на 2 с",portraitCrop:{cx:0.50,cy:0.22,size:0.20},skills:heroSkills.selena!.skills,skillDetails:heroSkills.selena!.text},
  {id:"echo",name:"Эхо",faction:"nebula",role:"fighter",rarity:"SR",skillText:"Копирует последний бафф врага на себя",portraitCrop:{cx:0.48,cy:0.27,size:0.26},skills:heroSkills.echo!.skills,skillDetails:heroSkills.echo!.text},
  {id:"runa",name:"Руна",faction:"nebula",role:"support",rarity:"R",skillText:"Дарит союзнице энергию для ульты",portraitCrop:{cx:0.48,cy:0.27,size:0.28},skills:heroSkills.runa!.skills,skillDetails:heroSkills.runa!.text},
  {id:"kaeli",name:"Каэли",faction:"aurora",role:"fighter",rarity:"R",skillText:"рывок 180% атаки + щит себе 15% maxHp",portraitCrop:{cx:0.52,cy:0.26,size:0.29},skills:heroSkills.kaeli!.skills,skillDetails:heroSkills.kaeli!.text},
  {id:"oriel",name:"Ориэль",faction:"aurora",role:"mage",rarity:"SR",skillText:"луч 160% атаки по двум различным врагам + лечение союзницы с наименьшим HP 10% maxHp",portraitCrop:{cx:0.55,cy:0.25,size:0.27},skills:heroSkills.oriel!.skills,skillDetails:heroSkills.oriel!.text},
  {id:"morra",name:"Морра",faction:"abyss",role:"tank",rarity:"R",skillText:"щит себе 30% maxHp + оглушение ближайшего врага 1 с",portraitCrop:{cx:0.51,cy:0.19,size:0.28},skills:heroSkills.morra!.skills,skillDetails:heroSkills.morra!.text},
  {id:"sirin",name:"Сирин",faction:"abyss",role:"support",rarity:"SR",skillText:"все враги −20% атаки на 4 с + союзницам вампиризм 10% на 4 с",portraitCrop:{cx:0.49,cy:0.22,size:0.28},skills:heroSkills.sirin!.skills,skillDetails:heroSkills.sirin!.text},
  {id:"bronnie",name:"Бронни",faction:"forge",role:"fighter",rarity:"R",skillText:"3 удара по 90% атаки",portraitCrop:{cx:0.54,cy:0.25,size:0.28},skills:heroSkills.bronnie!.skills,skillDetails:heroSkills.bronnie!.text},
  {id:"volta",name:"Вольта",faction:"forge",role:"mage",rarity:"SR",skillText:"цепная молния 140% атаки по 3 различным случайным врагам + −25% скорости атаки на 3 с",portraitCrop:{cx:0.53,cy:0.26,size:0.28},skills:heroSkills.volta!.skills,skillDetails:heroSkills.volta!.text},
  {id:"tea",name:"Тэа",faction:"nebula",role:"tank",rarity:"R",skillText:"щит союзницам переднего ряда 20% maxHp на 4 с",portraitCrop:{cx:0.49,cy:0.22,size:0.25},skills:heroSkills.tea!.skills,skillDetails:heroSkills.tea!.text},
  {id:"astrid",name:"Астрид",faction:"nebula",role:"shooter",rarity:"SR",skillText:"звёздный дождь 70% атаки по всем врагам",portraitCrop:{cx:0.58,cy:0.30,size:0.28},skills:heroSkills.astrid!.skills,skillDetails:heroSkills.astrid!.text},
  {id:"ingrid",name:"Ингрид",faction:"aurora",role:"tank",rarity:"SSR",skillText:heroSkills.ingrid!.text.ult,portraitCrop:{cx:0.47,cy:0.20,size:0.26},skills:heroSkills.ingrid!.skills,skillDetails:heroSkills.ingrid!.text,lore:"Слепая паладинша — не видит врагов, чувствует, кого нужно защитить"},
  {id:"kira",name:"Кира",faction:"abyss",role:"fighter",rarity:"SSR",skillText:heroSkills.kira!.text.ult,portraitCrop:{cx:0.46,cy:0.23,size:0.28},skills:heroSkills.kira!.skills,skillDetails:heroSkills.kira!.text},
  {id:"ferra",name:"Ферра",faction:"forge",role:"support",rarity:"SSR",skillText:heroSkills.ferra!.text.ult,portraitCrop:{cx:0.54,cy:0.24,size:0.30},skills:heroSkills.ferra!.skills,skillDetails:heroSkills.ferra!.text},
  {id:"snezhana",name:"Снежана",faction:"nebula",role:"shooter",rarity:"SSR",skillText:heroSkills.snezhana!.text.ult,portraitCrop:{cx:0.53,cy:0.22,size:0.28},skills:heroSkills.snezhana!.skills,skillDetails:heroSkills.snezhana!.text},
  {id:"eliana",name:"Элиана",faction:"aurora",role:"support",rarity:"SSR",skillText:heroSkills.eliana!.text.ult,portraitCrop:{cx:.525,cy:.31,size:.27},skills:heroSkills.eliana!.skills,skillDetails:heroSkills.eliana!.text},
  {id:"vespera",name:"Веспера",faction:"abyss",role:"mage",rarity:"SSR",skillText:heroSkills.vespera!.text.ult,portraitCrop:{cx:.51,cy:.205,size:.29},skills:heroSkills.vespera!.skills,skillDetails:heroSkills.vespera!.text},
  {id:"ragna",name:"Рагна",faction:"forge",role:"fighter",rarity:"SSR",skillText:heroSkills.ragna!.text.ult,portraitCrop:{cx:.545,cy:.175,size:.30},skills:heroSkills.ragna!.skills,skillDetails:heroSkills.ragna!.text},
  {id:"yunona",name:"Юнона",faction:"nebula",role:"tank",rarity:"SSR",skillText:heroSkills.yunona!.text.ult,portraitCrop:{cx:.50,cy:.225,size:.28},skills:heroSkills.yunona!.skills,skillDetails:heroSkills.yunona!.text},
  {id:"talia",name:"Талия",faction:"aurora",role:"fighter",rarity:"SSR",skillText:upcomingSkills.talia!.text.ult,portraitCrop:{cx:.50,cy:.205,size:.30},skills:upcomingSkills.talia!.skills,skillDetails:upcomingSkills.talia!.text},
  {id:"deya",name:"Дея",faction:"aurora",role:"shooter",rarity:"SSR",skillText:upcomingSkills.deya!.text.ult,portraitCrop:{cx:.52,cy:.33,size:.28},skills:upcomingSkills.deya!.skills,skillDetails:upcomingSkills.deya!.text},
  {id:"sola",name:"Сола",faction:"aurora",role:"mage",rarity:"SSR",skillText:upcomingSkills.sola!.text.ult,portraitCrop:{cx:.52,cy:.22,size:.30},skills:upcomingSkills.sola!.skills,skillDetails:upcomingSkills.sola!.text},
  {id:"gekla",name:"Гекла",faction:"abyss",role:"tank",rarity:"SSR",skillText:upcomingSkills.gekla!.text.ult,portraitCrop:{cx:.495,cy:.155,size:.30},skills:upcomingSkills.gekla!.skills,skillDetails:upcomingSkills.gekla!.text},
  {id:"neris",name:"Нерис",faction:"abyss",role:"support",rarity:"SSR",skillText:upcomingSkills.neris!.text.ult,portraitCrop:{cx:.52,cy:.205,size:.34},skills:upcomingSkills.neris!.skills,skillDetails:upcomingSkills.neris!.text},
  {id:"korvi",name:"Корви",faction:"abyss",role:"shooter",rarity:"SSR",skillText:upcomingSkills.korvi!.text.ult,portraitCrop:{cx:.51,cy:.225,size:.30},skills:upcomingSkills.korvi!.skills,skillDetails:upcomingSkills.korvi!.text},
  {id:"dina",name:"Дина",faction:"forge",role:"mage",rarity:"SSR",skillText:upcomingSkills.dina!.text.ult,portraitCrop:{cx:.50,cy:.205,size:.32},skills:upcomingSkills.dina!.skills,skillDetails:upcomingSkills.dina!.text},
  {id:"jun",name:"Джун",faction:"forge",role:"shooter",rarity:"SSR",skillText:upcomingSkills.jun!.text.ult,portraitCrop:{cx:.425,cy:.205,size:.28},skills:upcomingSkills.jun!.skills,skillDetails:upcomingSkills.jun!.text},
  {id:"bastia",name:"Бастия",faction:"forge",role:"tank",rarity:"SSR",skillText:upcomingSkills.bastia!.text.ult,portraitCrop:{cx:.505,cy:.215,size:.30},skills:upcomingSkills.bastia!.skills,skillDetails:upcomingSkills.bastia!.text},
  {id:"khrony",name:"Хрони",faction:"nebula",role:"support",rarity:"SSR",skillText:upcomingSkills.khrony!.text.ult,portraitCrop:{cx:.48,cy:.215,size:.28},skills:upcomingSkills.khrony!.skills,skillDetails:upcomingSkills.khrony!.text},
  {id:"mirazh",name:"Мираж",faction:"nebula",role:"mage",rarity:"SSR",skillText:upcomingSkills.mirazh!.text.ult,portraitCrop:{cx:.515,cy:.235,size:.28},skills:upcomingSkills.mirazh!.skills,skillDetails:upcomingSkills.mirazh!.text},
  {id:"lu",name:"Лу",faction:"nebula",role:"fighter",rarity:"SSR",skillText:upcomingSkills.lu!.text.ult,portraitCrop:{cx:.5,cy:.5,size:1},portraitSource:"hero-lu-face",skills:upcomingSkills.lu!.skills,skillDetails:upcomingSkills.lu!.text},
  ...beyondHeroes,
]

// Frozen campaign templates: adding recruits must never reshuffle existing enemies.
export const campaignEnemyCatalogIds = ["lyra", "seira", "mia", "nox", "vale", "tara", "airi", "gretta", "pix", "selena", "echo", "runa", "kaeli", "oriel", "morra", "sirin", "bronnie", "volta", "tea", "astrid", "ingrid", "kira", "ferra", "snezhana"] as const

/** Reserved for future unreleased recruits. */
export const upcomingHeroes: readonly HeroIdentity[] = [
]
