<script setup lang="ts">
import { formatInteger } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,ref,watch } from 'vue'
import { economyConfig,type SaveState,type Command,type EconomyConfig } from '../../meta'
import { artUrl } from '../ship/layout'
import { catalogEntries,comparisonPercent,crewEntries,emptyCrewFilters,factions,rarities,roles,selectCrew,type CrewSort } from './crew-model'
import EquipmentStorage from './EquipmentStorage.vue'
import HeroPage from './HeroPage.vue'
import ResonanceView from './ResonanceView.vue'
import './crew.css'

const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;config?:EconomyConfig}>()
defineEmits<{back:[];summon:[]}>()
const config=computed(()=>props.config??economyConfig)
const owned=computed(()=>crewEntries(props.state,config.value))
const catalog=computed(()=>catalogEntries(owned.value,config.value))
const tab=ref<'owned'|'all'>('owned')
const sorting=ref<CrewSort>('power')
const filters=ref(emptyCrewFilters())
const cards=computed(()=>selectCrew(tab.value==='owned'?owned.value:catalog.value,filters.value,sorting.value))
const filtersCount=computed(()=>Object.values(filters.value).filter(Boolean).length)
const filtersOpen=ref(false)
const sortOptions:Record<CrewSort,string>={power:'Сила',level:'Уровень',stars:'Звёзды',rarity:'Редкость'}
const storage=ref(false)
const resonance=ref(false)
const selected=ref<string|null>(null)
const index=computed(()=>cards.value.findIndex(card=>card.def.id===selected.value))
const current=computed(()=>cards.value[index.value])
watch(current,card=>{if(!card)selected.value=null})
function move(offset:number){
  const target=cards.value[index.value+offset]
  if(index.value>=0&&target)selected.value=target.def.id
}
</script>
<template>
  <HeroPage v-if="current" :entry="current" :state="state" :config="config" :busy="busy" :dispatch="dispatch"
    :standardized="tab==='all'" :has-previous="index>0" :has-next="index<cards.length-1" @back="selected=null" @previous="move(-1)" @next="move(1)" />
  <EquipmentStorage v-else-if="storage" :state="state" :config="config" :busy="busy" :dispatch="dispatch" @back="storage=false" />
  <ResonanceView v-else-if="resonance&&state.resonanceLevel!==null" :state="state" :config="config" :busy="busy" :dispatch="dispatch" @back="resonance=false" />
  <section v-else class="crew-view">
    <ScreenHeader title="Экипаж" class="crew-header" @back="$emit('back')">
      <button class="crew-header-action" aria-label="Призыв" :disabled="busy" @click="$emit('summon')"><img :src="artUrl('nav-summon')" alt="" width="42" height="42"><span>Призыв</span></button>
      <button class="crew-header-action" :aria-label="'Хранилище экипировки: '+state.equipment.items.length+' из '+config.equipment.maxItems" @click="storage=true">
        <img :src="artUrl('equip-armor-legendary')" alt="" width="42" height="42"><span>Вещи</span>
        <b v-if="state.equipment.items.length" class="crew-action-count" :class="{full:state.equipment.items.length>=config.equipment.maxItems}">{{ state.equipment.items.length }}</b>
      </button>
      <button v-if="state.resonanceLevel!==null" class="crew-header-action" :aria-label="'Резонанс, уровень: '+state.resonanceLevel" @click="resonance=true">
        <svg width="42" height="42" viewBox="0 0 42 42" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="16" cy="21" r="10" /><circle cx="26" cy="21" r="10" /></svg>
        <span>Резонанс</span><b class="crew-action-count">{{ state.resonanceLevel }}</b>
      </button>
    </ScreenHeader>
    <div class="gallery-tabs" aria-label="Галерея героинь">
      <button class="ship-button" :aria-pressed="tab==='owned'" @click="tab='owned'">Мои · {{ owned.length }}</button>
      <button class="ship-button" :aria-pressed="tab==='all'" @click="tab='all'">Все · {{ owned.length }}/{{ config.heroes.catalog.length }}</button>
      <button class="ship-button gallery-filter-toggle" :aria-label="'Фильтры, включено: '+filtersCount" :aria-expanded="filtersOpen" aria-controls="crew-filters" @click="filtersOpen=!filtersOpen">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h10m4 0h4M3 12h3m4 0h11M3 18h11m4 0h3" /><circle cx="15" cy="6" r="2" /><circle cx="8" cy="12" r="2" /><circle cx="16" cy="18" r="2" /></svg>
        <b v-if="filtersCount" class="crew-action-count">{{ filtersCount }}</b>
      </button>
    </div>
    <div v-if="filtersOpen" id="crew-filters" class="gallery-controls">
      <fieldset><legend>Сортировка</legend><div class="gallery-options">
        <button v-for="(name,id) in sortOptions" :key="id" type="button" :aria-label="'Сортировка: '+name" :aria-pressed="sorting===id" @click="sorting=id">{{ name }}</button>
      </div></fieldset>
      <fieldset><legend>Фракция</legend><div class="gallery-options gallery-factions">
        <button type="button" aria-label="Фракция: Все" :aria-pressed="filters.faction===''" @click="filters.faction=''">Все</button>
        <button v-for="(name,id) in factions" :key="id" type="button" :aria-label="'Фракция: '+name" :aria-pressed="filters.faction===id" @click="filters.faction=id"><img :src="artUrl('faction-'+id)" alt="" width="28" height="28"></button>
      </div></fieldset>
      <fieldset><legend>Роль</legend><div class="gallery-options">
        <button type="button" aria-label="Роль: Все" :aria-pressed="filters.role===''" @click="filters.role=''">Все</button>
        <button v-for="(name,id) in roles" :key="id" type="button" :aria-label="'Роль: '+name" :aria-pressed="filters.role===id" @click="filters.role=id">{{ name }}</button>
      </div></fieldset>
      <fieldset><legend>Редкость</legend><div class="gallery-options">
        <button type="button" aria-label="Редкость: Все" :aria-pressed="filters.rarity===''" @click="filters.rarity=''">Все</button>
        <button v-for="id in rarities" :key="id" type="button" :aria-label="'Редкость: '+id" :aria-pressed="filters.rarity===id" @click="filters.rarity=id">{{ id }}</button>
      </div></fieldset>
      <button v-if="filtersCount" class="gallery-reset" @click="filters=emptyCrewFilters()">Сбросить</button>
    </div>
    <p v-if="tab==='all'" class="ship-small gallery-caption">Сила при равной прокачке · уровень 100, 5★</p>
    <p v-if="!cards.length" class="ship-placeholder">{{ tab==='owned'&&!owned.length?'Экипаж пока пуст. Получите героинь в разделе «Призыв».':'По этим фильтрам героинь нет.' }}</p>
    <button v-for="card in cards" :key="card.def.id" type="button" class="ship-placeholder crew-row" :class="{unowned:!card.hero}" :data-hero-id="card.def.id" @click="selected=card.def.id">
      <img class="crew-portrait" :class="['crew-rarity-'+card.def.rarity,{'beyond-face':card.def.faction==='beyond'}]" :src="artUrl('hero-'+card.def.id+'-face')" alt="" width="60" height="60" loading="lazy">
      <span class="crew-row-info">
        <strong>{{ card.def.name }} <span v-if="card.inSquad" class="crew-squad-mark" title="В отряде" aria-label="В отряде">✓</span></strong>
        <span class="crew-row-meta"><img class="crew-emblem" :src="artUrl('faction-'+card.def.faction)" alt="">{{ factions[card.def.faction] }} · {{ roles[card.def.role] }} · {{ card.def.rarity }}</span>
        <span v-if="card.hero">{{ '★'.repeat(card.hero.stars) }} · Ур. {{ card.effectiveLevel }}<template v-if="card.effectiveLevel>card.hero.level"> (Резонанс)</template></span>
        <span v-else>Не получена</span>
        <span v-if="card.strongerThan" class="crew-comparison">Сильнее {{ card.strongerThan.name }} на {{ comparisonPercent(card.strongerThan.percent) }}%</span>
      </span>
      <strong class="crew-power" aria-label="Сила">{{ formatInteger(card.power) }}</strong>
    </button>
  </section>
</template>
