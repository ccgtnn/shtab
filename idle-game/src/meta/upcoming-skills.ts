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
}
