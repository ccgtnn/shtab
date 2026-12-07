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
const filtersActive=computed(()=>Object.values(filters.value).some(Boolean))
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
    <ScreenHeader title="Экипаж" @back="$emit('back')" />
    <button class="ship-button" :disabled="busy" @click="$emit('summon')">Призыв</button>
    <button class="ship-button" @click="storage=true">Хранилище экипировки · {{ state.equipment.items.length }}/{{ config.equipment.maxItems }}</button>
    <button v-if="state.resonanceLevel!==null" class="ship-button" @click="resonance=true">Резонанс · {{ state.resonanceLevel }}</button>
    <p>Осколки: {{ formatInteger(state.shards) }}</p>
    <div class="gallery-tabs" aria-label="Галерея героинь">
      <button class="ship-button" :aria-pressed="tab==='owned'" @click="tab='owned'">Мои · {{ owned.length }}</button>
      <button class="ship-button" :aria-pressed="tab==='all'" @click="tab='all'">Все · {{ owned.length }}/{{ config.heroes.catalog.length }}</button>
    </div>
    <div class="gallery-controls">
      <label>Сортировка
        <select v-model="sorting"><option value="power">Сила</option><option value="level">Уровень</option><option value="stars">Звёзды</option><option value="rarity">Редкость</option></select>
      </label>
      <label>Фракция
        <select v-model="filters.faction"><option value="">Все</option><option v-for="(name,id) in factions" :key="id" :value="id">{{ name }}</option></select>
      </label>
      <label>Роль
        <select v-model="filters.role"><option value="">Все</option><option v-for="(name,id) in roles" :key="id" :value="id">{{ name }}</option></select>
      </label>
      <label>Редкость
        <select v-model="filters.rarity"><option value="">Любая</option><option v-for="id in rarities" :key="id">{{ id }}</option></select>
      </label>
    </div>
    <button class="ship-button" :disabled="!filtersActive" @click="filters=emptyCrewFilters()">Сбросить</button>
    <p v-if="tab==='all'" class="ship-small gallery-caption">Сила при равной прокачке · уровень 100, 5★</p>
    <p v-if="!cards.length" class="ship-placeholder">{{ tab==='owned'&&!owned.length?'Экипаж пока пуст. Получите героинь в разделе «Призыв».':'По этим фильтрам героинь нет.' }}</p>
    <button v-for="card in cards" :key="card.def.id" type="button" class="ship-placeholder crew-row" :class="{unowned:!card.hero}" :data-hero-id="card.def.id" @click="selected=card.def.id">
      <img class="crew-portrait" :class="'crew-rarity-'+card.def.rarity" :src="artUrl('hero-'+card.def.id+'-face')" alt="" width="64" height="64" loading="lazy">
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
