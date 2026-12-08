import type { SkillSet,SkillTextDetail } from '../core'
interface Entry {text:SkillTextDetail;skills:SkillSet}
export const upcomingSkills:Readonly<Record<string,Entry>>={
 talia:{
  text:{passive:'Каждая атака дополнительно наносит 8% суммы текущих щитов живых союзниц, не больше 100% своей атаки',ult:'Щит себе 12% maxHp на 4 с, затем 180% атаки + 20% щитов отряда по цели; добавка не больше 250% атаки',firstUpgrade:'Дополнительный урон пассивки — 11% щитов',secondUpgrade:'Добавка ульты — 30% щитов'},
  skills:{passive:[{trigger:'onAttack',connectedHits:true,effects:[{kind:'damage',target:'attackTarget',amount:0,shieldBonus:{fraction:{base:.08,first:.11},cap:1}}]}],ult:[{kind:'shield',target:'self',scale:'maxHp',amount:.12,durationMs:4000},{kind:'damage',target:'target',amount:1.8,shieldBonus:{fraction:{base:.20,second:.30},cap:2.5}}]}
 },
 deya:{
  text:{passive:'Урон по целям заднего ряда +20%',ult:'120% атаки по врагине заднего ряда с наименьшей долей HP (если ряд пуст — по любой) и Метка на 3 с: обычные атаки союзниц направлены в неё; провокация сильнее',firstUpgrade:'Помеченная получает +15% урона',secondUpgrade:'Метка длится 4 с'},
  skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'back-row-damage',modifier:'backRowDamage',amount:.2}]}],ult:[{kind:'damage',target:'lowestHpBackEnemy',amount:1.2,mark:{durationMs:{base:3000,second:4000},damageTaken:{base:0,first:.15}}}]}
 },
 sola:{
  text:{passive:'За каждое снятое ею усиление получает 10 энергии',ult:'Снимает с каждой врагини 1 самый свежий временный бафф или щит, затем 110% атаки по всем; если снимать было нечего — ещё 40% атаки. Постоянные пассивки не снимаются, снятый щит не взрывается',firstUpgrade:'Основной урон ульты — 140% атаки',secondUpgrade:'Снимает по 2 усиления'},
  skills:{passive:[{trigger:'onDispel',effects:[{kind:'buff',target:'self',key:'dispel-energy',modifier:'energy',amount:10}]}],ult:[{kind:'dispel',target:'allEnemies',amount:{base:1,second:2}},{kind:'damage',target:'allEnemies',amount:{base:1.1,first:1.4},dispelMissBonus:.4}]}
 },
 gekla:{
  text:{passive:'Долг: 40% урона после щитов откладывается на 5 равных списаний раз в секунду; списание обходит защиту, щиты и реакции, не даёт энергии, но может убить. Феникс спасает',ult:'Стирает оставшийся Долг, лечит на 50% стёртого и даёт щит 15% maxHp на 4 с',firstUpgrade:'Лечение — 70% стёртого долга',secondUpgrade:'Откладывает 50% урона'},
  skills:{passive:[{trigger:'always',effects:[{kind:'deferDamage',target:'self',key:'debt',amount:{base:.4,second:.5},intervalMs:1000,ticks:5}]}],ult:[{kind:'clearDebt',target:'self',amount:{base:.5,first:.7}},{kind:'shield',target:'self',scale:'maxHp',amount:.15,durationMs:4000}]}
 },
 neris:{
  text:{passive:'Каждая 3-я атака: Проклятие на 4 с, получаемое лечение −50%',ult:'90% атаки по всем врагиням и Лечение = урон на 4 с: вместо лечения урон 60% его величины, до 12% maxHp за раз, без энергии и ответных реакций; действует на навыки, вампиризм и ауры',firstUpgrade:'Проклятие и обращение лечения длятся 5 с',secondUpgrade:'Обращает 90% величины лечения в урон'},
  skills:{passive:[{trigger:'onAttack',every:3,effects:[{kind:'debuff',target:'attackTarget',key:'healing-curse',modifier:'healingReceived',amount:-.5,durationMs:{base:4000,first:5000}}]}],ult:[{kind:'damage',target:'allEnemies',amount:.9},{kind:'debuff',target:'allEnemies',key:'healing-reversal',modifier:'reverseHealing',amount:{base:.6,second:.9},healingDamageCap:.12,durationMs:{base:4000,first:5000}}]}
 },
 korvi:{
  text:{passive:'Каждая смерть с любой стороны даёт +12% атаки до конца боя, до 6 зарядов; каждый боец считается один раз, смерти учитываются и за дверью',ult:'230% атаки по врагине с наименьшей долей HP; убийство даёт ещё 1 заряд сверх обычного, до общего предела',firstUpgrade:'Каждый заряд даёт +15% атаки',secondUpgrade:'Урон ульты — 280% атаки'},
  skills:{passive:[{trigger:'onAnyDeath',uniqueTargets:true,whileExiled:true,effects:[{kind:'buff',target:'self',key:'scavenger',modifier:'attack',amount:{base:.12,first:.15},maxStacks:6}]},{trigger:'onTargetDeath',cause:'ult',uniqueTargets:true,effects:[{kind:'buff',target:'self',key:'scavenger',modifier:'attack',amount:{base:.12,first:.15},maxStacks:6}]}],ult:[{kind:'damage',target:'lowestHpEnemy',amount:{base:2.3,second:2.8}}]}
 },
 dina:{
  text:{passive:'Каждая 4-я атака бросает петарду: 35% атаки двум разным случайным врагиням',ult:'Бомба: через 3 с наносит 230% атаки всем врагиням; атака фиксируется при установке. Оглушение не мешает, изгнание ставит отсчёт на паузу; при смерти взрывается сразу вполсилы',firstUpgrade:'Взрыв — 270% атаки',secondUpgrade:'Полный взрыв оглушает на 0,5 с'},
  skills:{passive:[{trigger:'onAttack',every:4,includeMissOrKill:true,effects:[{kind:'damage',target:{randomDistinctEnemies:2},amount:.35}]}],ult:[{kind:'bomb',target:'self',amount:{base:2.3,first:2.7},delayMs:3000,stunMs:{base:0,second:500}}]}
 },
 jun:{
  text:{passive:'Попадание обычной атакой по переднему ряду пробивает цель: 35% атаки случайной врагине заднего ряда',ult:'200% атаки по цели и 140% по остальным врагиням заднего ряда',firstUpgrade:'Пробитие — 45% атаки',secondUpgrade:'Ульта — 240% по цели и 170% по остальному заднему ряду'},
  skills:{passive:[{trigger:'onAttack',connectedHits:true,targetPosition:'front',effects:[{kind:'damage',target:'randomBackEnemy',amount:{base:.35,first:.45}}]}],ult:[{kind:'damage',target:'attackTarget',amount:{base:2,second:2.4}},{kind:'damage',target:'backRowEnemiesExceptTarget',amount:{base:1.4,second:1.7}}]}
 },
 bastia:{
  text:{passive:'Другая союзница, опустившаяся ниже 30% HP после урона, получает щит 18% своего maxHp на 4 с: один раз за бой на каждую, пока Бастия жива и не изгнана. От смертельного удара не спасает',ult:'Щит 25% maxHp на 4 с себе и другой союзнице с наименьшей долей HP; самой Бастии −25% получаемого урона на 4 с',firstUpgrade:'Пассивный щит — 22% maxHp',secondUpgrade:'Порог срабатывания — 40% HP'},
  skills:{passive:[{trigger:'onAllySurvivedHit',uniqueTargets:true,targetHpBelow:{base:.3,second:.4},effects:[{kind:'shield',target:'attackTarget',scale:'maxHp',amount:{base:.18,first:.22},durationMs:4000}]}],ult:[{kind:'shield',target:'self',scale:'maxHp',amount:.25,durationMs:4000},{kind:'shield',target:'lowestHpOtherAlly',scale:'maxHp',amount:.25,durationMs:4000},{kind:'buff',target:'self',key:'bastia-guard',modifier:'damageTaken',amount:-.25,durationMs:4000}]}
 },
 khrony:{
  text:{passive:'Раз в 6 с снимает 1 дебафф или оглушение с союзницы с наименьшей долей HP, у которой он есть',ult:'Отмотка: живым союзницам возвращает 60% HP, потерянного за последние 3 с, до 35% maxHp. Учитывается и Долг; лечение подчиняется правилам Нерис. Те же потери повторно не используются',firstUpgrade:'Возвращает 75% потерь HP',secondUpgrade:'Учитывает последние 4 с'},
  skills:{passive:[{trigger:'onTick',intervalMs:6000,effects:[{kind:'buff',target:'lowestHpDebuffedAlly',key:'rewind-cleanse',modifier:'cleanse',amount:1}]}],ult:[{kind:'rewind',target:'allAllies',amount:{base:.6,first:.75},windowMs:{base:3000,second:4000},cap:.35}]}
 },
 mirazh:{
  text:{passive:'Начинает бой с Иллюзией: один прямой удар полностью игнорируется без перенаправления, энергии и ответных реакций; действует 6 с и не складывается',ult:'Иллюзия двум другим союзницам с наименьшей долей HP и 130% атаки двум разным случайным врагиням. Иллюзия не блокирует яд, долг, обращённое лечение, взрывы щита и тайлы; Сола её снимает',firstUpgrade:'Иллюзия трём союзницам',secondUpgrade:'При срабатывании Иллюзии её хозяйка получает 10 энергии'},
  skills:{passive:[{trigger:'always',effects:[{kind:'illusion',target:'self',amount:1,durationMs:6000,energyOnBlock:{base:0,second:10}}]}],ult:[{kind:'illusion',target:{lowestHpOtherAllies:{base:2,first:3}},amount:1,durationMs:6000,energyOnBlock:{base:0,second:10}},{kind:'damage',target:{randomDistinctEnemies:2},amount:1.3}]}
 },
 lu:{
  text:{passive:'20% шанс уклониться от обычной атаки и сразу контратаковать атаковавшую на 110% атаки. В оглушении и изгнании не уклоняется; от контрудара нельзя уклониться, цепочки контрударов нет',ult:'3 удара по 100% атаки по цели и +30% уклонения на 4 с; общий предел уклонения — 60%',firstUpgrade:'Контрудар — 140% атаки',secondUpgrade:'Базовое уклонение — 25%'},
  skills:{passive:[{trigger:'always',effects:[{kind:'buff',target:'self',key:'evasion',modifier:'dodge',amount:{base:.2,second:.25}}]},{trigger:'onDodge',effects:[{kind:'damage',target:'attacker',amount:{base:1.1,first:1.4}}]}],ult:[{kind:'damage',target:'attackTarget',amount:1,hits:3},{kind:'buff',target:'self',key:'evasion-ult',modifier:'dodge',amount:.3,durationMs:4000}]}
 },

}
