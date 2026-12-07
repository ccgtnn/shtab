<script setup lang="ts">
import ScreenHeader from '../ScreenHeader.vue'
import { computed,ref,watch } from 'vue'
import { economyConfig,type SaveState,type Command,type EconomyConfig } from '../../meta'
import { artUrl } from '../ship/layout'
import { crewEntries,factions,roles } from './crew-model'
import EquipmentStorage from './EquipmentStorage.vue'
import HeroPage from './HeroPage.vue'
import ResonanceView from './ResonanceView.vue'
import './crew.css'

const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;config?:EconomyConfig}>()
defineEmits<{back:[];summon:[]}>()
const config=computed(()=>props.config??economyConfig)
const cards=computed(()=>crewEntries(props.state,config.value))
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
    :has-previous="index>0" :has-next="index<cards.length-1" @back="selected=null" @previous="move(-1)" @next="move(1)" />
  <EquipmentStorage v-else-if="storage" :state="state" :config="config" :busy="busy" :dispatch="dispatch" @back="storage=false" />
  <ResonanceView v-else-if="resonance&&state.resonanceLevel!==null" :state="state" :config="config" :busy="busy" :dispatch="dispatch" @back="resonance=false" />
  <section v-else class="crew-view">
    <ScreenHeader title="Экипаж" @back="$emit('back')" />
    <button class="ship-button" :disabled="busy" @click="$emit('summon')">Призыв</button>
    <button class="ship-button" @click="storage=true">Хранилище экипировки · {{ state.equipment.items.length }}/{{ config.equipment.maxItems }}</button>
    <button v-if="state.resonanceLevel!==null" class="ship-button" @click="resonance=true">Резонанс · {{ state.resonanceLevel }}</button>
    <p>Осколки: {{ state.shards }}</p>
    <p v-if="!cards.length" class="ship-placeholder">Экипаж пока пуст. Получите героинь в разделе «Призыв».</p>
    <button v-for="card in cards" :key="card.def.id" type="button" class="ship-placeholder crew-row" :data-hero-id="card.def.id" @click="selected=card.def.id">
      <img class="crew-portrait" :class="'crew-rarity-'+card.def.rarity" :src="artUrl('hero-'+card.def.id+'-face')" alt="" width="64" height="64">
      <span class="crew-row-info">
        <strong>{{ card.def.name }} <span v-if="card.inSquad" class="crew-squad-mark" title="В отряде" aria-label="В отряде">✓</span></strong>
        <span class="crew-row-meta"><img class="crew-emblem" :src="artUrl('faction-'+card.def.faction)" alt="">{{ factions[card.def.faction] }} · {{ roles[card.def.role] }} · {{ card.def.rarity }}</span>
        <span>{{ '★'.repeat(card.hero.stars) }} · Ур. {{ card.effectiveLevel }}<template v-if="card.effectiveLevel>card.hero.level"> (Резонанс)</template></span>
      </span>
      <strong class="crew-power" aria-label="Сила">{{ card.power.toLocaleString('ru-RU') }}</strong>
    </button>
  </section>
</template>
