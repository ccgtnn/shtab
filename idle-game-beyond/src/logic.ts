import type { HeroIdentity } from '../../idle-game/src/core'
export const beyondStatMultiplier=1.10
const upgrades={firstUpgrade:'Рост характеристик по правилам SSR. Коэффициенты умений сохраняются.',secondUpgrade:'Рост характеристик по правилам SSR. Коэффициенты умений сохраняются.'}
export const beyondHeroes:readonly (HeroIdentity & {chapter:number})[]=[
 {id:'zovushchaya',name:'Зовущая',faction:'beyond',role:'mage',rarity:'SSR',chapter:21,portraitCrop:{cx:.5,cy:.2,size:.4},skillText:'Призывает случайную SSR на 8 с.',
  skillDetails:{...upgrades,ult:'На 8 с призывает случайную SSR вне отряда с полной энергией. Приоритет — героини игрока; иначе SSR из каталога с уровнем и звёздами Зовущей.',passive:'Когда погибает союзница, получает 30 энергии.'},
  skills:{ult:[{kind:'summonHero',target:'self',amount:1,durationMs:8000}],passive:[{trigger:'onAnyDeath',targetSide:'ally',effects:[{kind:'buff',target:'self',modifier:'energy',amount:30,key:'call-energy'}]}]}},
 {id:'sadovnitsa',name:'Садовница',faction:'beyond',role:'support',rarity:'SSR',chapter:31,portraitCrop:{cx:.5,cy:.2,size:.4},skillText:'Возвращает павшую союзницу и лечит отряд.',
  skillDetails:{...upgrades,ult:'Раз за бой воскрешает первую павшую союзницу с 50% макс. HP. Иначе лечит самую раненую на 30% её макс. HP.',passive:'Каждые 6 с лечит самую раненую союзницу на 4% её макс. HP.'},
  skills:{ult:[{kind:'rescue',target:'lowestHpAlly',key:'garden-revive',amount:.50,revive:true,fallbackHeal:.30}],passive:[{trigger:'onTick',intervalMs:6000,effects:[{kind:'heal',target:'lowestHpAlly',amount:.04,scale:'maxHp'}]}]}},
 {id:'bezymyannaya',name:'Безымянная',faction:'beyond',role:'fighter',rarity:'SSR',chapter:41,portraitCrop:{cx:.5,cy:.2,size:.4},skillText:'Повторяет последнюю ульту союзницы.',
  skillDetails:{...upgrades,ult:'Повторяет последнюю ульту союзницы в этом бою с силой 80%. Если ульт ещё не было — удар 250% атаки по ближайшей врагине.',passive:'В начале боя получает к атаке 10% от атаки самой сильной союзницы.'},
  skills:{ult:[{kind:'repeatUlt',target:'frontEnemy',amount:.80,fallbackDamage:2.50}],passive:[{trigger:'always',effects:[{kind:'buff',target:'self',modifier:'attack',amount:.10,scale:'strongestAllyAttack',key:'nameless-attack'}]}]}},
 {id:'zodchaya',name:'Первая Зодчая',faction:'beyond',role:'tank',rarity:'SSR',chapter:51,portraitCrop:{cx:.5,cy:.2,size:.4},skillText:'Очищает отряд и снимает усиления врагинь.',
  skillDetails:{...upgrades,ult:'Снимает все негативные эффекты с союзниц и все положительные эффекты с врагинь.',passive:'В начале боя даёт всем союзницам щит 10% от своего макс. HP.'},
  skills:{ult:[{kind:'dispel',target:'allAllies',amount:1,all:true,polarity:'negative'},{kind:'dispel',target:'allEnemies',amount:1,all:true,polarity:'positive'}],passive:[{trigger:'always',effects:[{kind:'shield',target:'allAllies',amount:.10,scale:'sourceMaxHp',key:'architect-shield'}]}]}},
 {id:'poyushchaya',name:'Поющая',faction:'beyond',role:'support',rarity:'SSR',chapter:61,portraitCrop:{cx:.5,cy:.2,size:.4},skillText:'Усыпляет сильнейших врагинь и лечит отряд.',
  skillDetails:{...upgrades,ult:'Усыпляет 2 врагинь с наибольшей атакой на 4 с: они не атакуют и не копят энергию, урон не будит. Пока хотя бы одна спит, все союзницы лечатся на 4% макс. HP в секунду.',passive:'Атакованная врагиня 3 с копит энергию на 20% медленнее.'},
  skills:{ult:[{kind:'control',target:{highestAttackEnemies:2},control:'sleep',amount:1,sleepHeal:.04,durationMs:4000,key:'lullaby-sleep'}],passive:[{trigger:'onAttack',includeMissOrKill:true,effects:[{kind:'debuff',target:'attackTarget',modifier:'energyGain',amount:-.20,durationMs:3000,key:'song-energy'}]}]}}
]
export const isSummonOnly=(heroId:string)=>beyondHeroes.some(hero=>hero.id===heroId)
export const availableBeyond=(maxReachedChapter:number)=>beyondHeroes.filter(hero=>hero.chapter<=maxReachedChapter)
export const cabinHeroIds=(ids:readonly string[])=>ids.filter(id=>!isSummonOnly(id))
