<script setup lang="ts">
import { computed } from 'vue'
import { economyConfig,heroDefinition,heroStats,heroLevelCap,heroLevelCost,heroBreakthroughCost,needsHeroBreakthrough,type SaveState,type Command,type EconomyConfig } from '../../meta'
import './crew.css'
import { artUrl } from '../ship/layout'
const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;config?:EconomyConfig}>()
defineEmits<{back:[];summon:[]}>()
const config=computed(()=>props.config??economyConfig)
const factions={aurora:'Аврора',abyss:'Бездна',forge:'Кузня',nebula:'Туманность'}
const roles={tank:'Танк',fighter:'Боец',shooter:'Стрелок',mage:'Маг',support:'Поддержка'}
const cards=computed(()=>Object.entries(props.state.heroes).flatMap(([id,hero])=>{
  const def=heroDefinition(id,config.value)
  if(!def)return []
  return [{def,hero,stats:heroStats(def,hero,config.value),cap:heroLevelCap(hero,config.value),levelCost:heroLevelCost(props.state,hero,config.value),breakCost:heroBreakthroughCost(props.state,hero,config.value),needsBreak:needsHeroBreakthrough(hero,config.value)}]
}))
</script>
<template>
  <section class="crew-view">
    <h2>Экипаж</h2>
    <p>Осколки: {{ state.shards }}</p>
    <button class="ship-button" :disabled="busy" @click="$emit('summon')">Призыв</button>
    <p v-if="!cards.length" class="ship-placeholder">Экипаж пока пуст. Получите героинь в разделе «Призыв».</p>
    <article v-for="card in cards" :key="card.def.id" class="ship-placeholder crew-card">
      <header class="crew-heading">
        <img class="crew-portrait" :src="artUrl('hero-'+card.def.id+'-face')" alt="">
        <div><h3>{{ card.def.name }}</h3><p><img class="crew-emblem" :src="artUrl('faction-'+card.def.faction)" alt="">{{ factions[card.def.faction] }} · {{ roles[card.def.role] }} · {{ card.def.rarity }}</p></div>
      </header>
      <img class="crew-splash" :src="artUrl('hero-'+card.def.id)" :alt="card.def.name" loading="lazy" width="720" height="1080">
      <p>{{ card.hero.stars }}★ · Уровень {{ card.hero.level }} / {{ card.cap }}</p>
      <dl class="ship-feed">
        <dt>HP</dt><dd>{{ card.stats.hp }}</dd>
        <dt>Атака</dt><dd>{{ card.stats.attack }}</dd>
        <dt>Защита</dt><dd>{{ card.stats.defense }}</dd>
        <dt>Скорость атаки</dt><dd>{{ card.stats.attackSpeed }}</dd>
      </dl>
      <p>{{ card.def.skillText }}</p>
      <button class="ship-button" :disabled="busy||card.needsBreak||card.hero.level>=card.cap" @click="dispatch({type:'hero-level-up',id:card.def.id})">Улучшить · {{ card.levelCost.heroXp }} опыта / {{ card.levelCost.credits }} кредитов</button>
      <button class="ship-button" :disabled="busy||!card.needsBreak" @click="dispatch({type:'hero-breakthrough',id:card.def.id})">Прорыв · {{ card.breakCost.essence }} эссенции</button>
      <button class="ship-button" :disabled="busy||card.hero.level===1" @click="dispatch({type:'hero-reset',id:card.def.id})">Сбросить</button>
    </article>
    <button class="ship-button" @click="$emit('back')">Назад</button>
  </section>
</template>
