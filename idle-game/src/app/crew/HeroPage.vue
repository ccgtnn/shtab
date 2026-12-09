<script setup lang="ts">
import { formatInteger,formatSpeed } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,ref } from 'vue'
import { upgradeThresholds } from '../../core'
import { heroStats,equipmentStats,heroLevelCap,heroLevelCost,heroBreakthroughCost,needsHeroBreakthrough,type SaveState,type Command,type EconomyConfig } from '../../meta'
import { artUrl } from '../ship/layout'
import HeroEquipment from './HeroEquipment.vue'
import { equalProgress,factions,roles,type CrewEntry } from './crew-model'

const props=defineProps<{entry:CrewEntry;state:SaveState;config:EconomyConfig;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;hasPrevious:boolean;hasNext:boolean;standardized?:boolean}>()
defineEmits<{back:[];previous:[];next:[]}>()
const tabs=[{id:'hero',label:'Героиня',icon:'♟'},{id:'skill',label:'Навык',icon:'✦'},{id:'equipment',label:'Экипировка',icon:'⚙'}] as const
const tab=ref<(typeof tabs)[number]['id']>('hero')
const def=computed(()=>props.entry.def)
const hero=computed(()=>props.entry.hero)
const stats=computed(()=>hero.value
  ? equipmentStats(heroStats(def.value,{...hero.value,level:props.entry.effectiveLevel},props.config),props.state,def.value.id,props.config)
  : heroStats(def.value,equalProgress,props.config))
const cap=computed(()=>heroLevelCap(hero.value??equalProgress,props.config))
const levelCost=computed(()=>heroLevelCost(props.state,hero.value??equalProgress,props.config))
const breakCost=computed(()=>heroBreakthroughCost(props.state,hero.value??equalProgress,props.config))
const needsBreak=computed(()=>needsHeroBreakthrough(hero.value??equalProgress,props.config))
const thresholds=computed(()=>upgradeThresholds(def.value.rarity))
const upgrades=computed(()=>[
  {stars:thresholds.value[0],text:def.value.skillDetails?.firstUpgrade??'—'},
  {stars:thresholds.value[1],text:def.value.skillDetails?.secondUpgrade??'—'},
])
</script>
<template>
  <section class="crew-view hero-page">
    <ScreenHeader :title="def.name" @back="$emit('back')">
    <nav class="hero-navigation" aria-label="Переключение героинь">
      <button type="button" class="ship-button" aria-label="Предыдущая героиня" :disabled="!hasPrevious" @click="$emit('previous')">‹</button>
      <button type="button" class="ship-button" aria-label="Следующая героиня" :disabled="!hasNext" @click="$emit('next')">›</button>
    </nav>
    </ScreenHeader>
    <div v-if="hero" class="hero-tabs" aria-label="Разделы героини">
      <button v-for="item in tabs" :key="item.id" type="button" class="ship-button hero-tab" :aria-pressed="tab===item.id" @click="tab=item.id">
        <span aria-hidden="true">{{ item.icon }}</span>{{ item.label }}
      </button>
    </div>
    <article v-if="!hero||tab==='hero'" class="ship-placeholder crew-card">
      <header class="crew-heading">
        <img class="crew-portrait hero-page-portrait" :class="['crew-rarity-'+def.rarity,{'beyond-face':def.faction==='beyond'}]" :src="artUrl('hero-'+def.id+'-face')" alt="" width="64" height="64" loading="lazy">
        <div><p><img class="crew-emblem" :src="artUrl('faction-'+def.faction)" alt="">{{ factions[def.faction] }} · {{ roles[def.role] }} · {{ def.rarity }}</p><p>{{ standardized?'Сила при равной прокачке':'Сила' }} · {{ formatInteger(entry.power) }}</p></div>
      </header>
      <img class="crew-splash" :src="artUrl('hero-'+def.id)" :alt="def.name" loading="lazy" width="720" height="1080">
      <p v-if="def.lore">{{ def.lore }}</p>
      <p v-if="!hero">Не получена</p>
      <template v-if="hero">
      <p>{{ hero.stars }}★ · Уровень {{ hero.level }} / {{ cap }}</p>
      <p v-if="entry.effectiveLevel>hero.level">Ур. {{ entry.effectiveLevel }} (Резонанс)</p>
      <dl class="ship-feed">
        <dt>HP</dt><dd>{{ formatInteger(stats.hp) }}</dd>
        <dt>Атака</dt><dd>{{ formatInteger(stats.attack) }}</dd>
        <dt>Защита</dt><dd>{{ formatInteger(stats.defense) }}</dd>
        <dt>Скорость атаки</dt><dd>{{ formatSpeed(stats.attackSpeed) }}</dd>
      </dl>
      <button class="ship-button" :disabled="busy||needsBreak||hero.level>=cap" @click="dispatch({type:'hero-level-up',id:def.id})">Улучшить · {{ formatInteger(levelCost.heroXp) }} опыта / {{ formatInteger(levelCost.credits) }} кредитов</button>
      <button class="ship-button" :disabled="busy||!needsBreak" @click="dispatch({type:'hero-breakthrough',id:def.id})">Прорыв · {{ formatInteger(breakCost.essence) }} эссенции</button>
      <button class="ship-button" :disabled="busy||hero.level===1" @click="dispatch({type:'hero-reset',id:def.id})">Сбросить</button>
      </template>
    </article>
    <article v-if="!hero||tab==='skill'" class="ship-placeholder crew-card hero-skills">
      <h3>Пассивка</h3><p>{{ def.skillDetails?.passive??'—' }}</p>
      <h3>Ульта</h3><p>{{ def.skillDetails?.ult??def.skillText }}</p>
      <section v-for="(upgrade,i) in upgrades" :key="i" class="hero-upgrade">
        <h3>{{ i+1 }}-е усиление · {{ upgrade.stars }}★</h3>
        <p>{{ upgrade.text }}</p>
        <p v-if="hero" class="ship-small" :class="{'hero-unlocked':hero.stars>=upgrade.stars}">{{ hero.stars>=upgrade.stars?'✓ Открыто':'🔒 Закрыто' }}</p>
      </section>
    </article>
    <HeroEquipment v-if="hero&&tab==='equipment'" :key="def.id" :hero-id="def.id" :state="state" :config="config" :busy="busy" :dispatch="dispatch" />
  </section>
</template>
