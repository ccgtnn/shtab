import type { HeroIdentity } from '../core'
import { heroSkills } from './hero-skills'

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
]
