<script setup lang="ts">
import { formatInteger } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,ref } from 'vue'
import { equipmentSlots,equipmentRarities,equipmentOwner,heroDefinition,salvageValue,type EquipmentSlot,type EquipmentRarity,type SaveState,type EconomyConfig,type Command } from '../../meta'
import { slotNames,rarityNames } from './equipment-ui'
import EquipmentIcon from './EquipmentIcon.vue'
import EquipmentRefinement from './EquipmentRefinement.vue'
const props=defineProps<{state:SaveState;config:EconomyConfig;busy:boolean;dispatch:(cmd:Command)=>Promise<boolean>}>()
defineEmits<{back:[]}>()
const slot=ref<EquipmentSlot|''>(''),rarity=ref<EquipmentRarity|''>(''),confirm=ref(false)
const items=computed(()=>props.state.equipment.items.filter(i=>(!slot.value||i.slot===slot.value)&&(!rarity.value||i.rarity===rarity.value)))
const bulk=computed(()=>props.state.equipment.items.filter(i=>(i.rarity==='common'||i.rarity==='rare')&&!equipmentOwner(props.state,i.id)).map(i=>i.id))
async function dismantle(){if(await props.dispatch({type:'dismantle',ids:bulk.value}))confirm.value=false}
</script>
<template><section class="crew-view equip-panel"><ScreenHeader title="Хранилище экипировки" @back="$emit('back')" />
<p>{{ state.equipment.items.length }}/{{ config.equipment.maxItems }} · Опыт экипировки: {{ formatInteger(state.equipment.equipXp) }}</p>
<label>Слот <select v-model="slot"><option value="">Все</option><option v-for="s in equipmentSlots" :key="s" :value="s">{{ slotNames[s] }}</option></select></label>
<label>Редкость <select v-model="rarity"><option value="">Все</option><option v-for="r in equipmentRarities" :key="r" :value="r">{{ rarityNames[r] }}</option></select></label>
<button class="ship-button" :disabled="busy||!bulk.length" @click="confirm=true">Разобрать всё обычное и редкое, кроме надетого ({{ bulk.length }})</button>
<div v-if="confirm" class="ship-placeholder" role="alertdialog" aria-label="Подтверждение разбора"><p>Разобрать {{ bulk.length }} вещей?</p><button class="ship-button" :disabled="busy||!bulk.length" @click="dismantle">Подтвердить</button><button class="ship-button" @click="confirm=false">Отмена</button></div>
<div v-for="item in items" :key="item.id" class="equip-row"><EquipmentIcon :item="item" :config="config" /><div class="equip-info"><strong>{{ slotNames[item.slot] }} · {{ rarityNames[item.rarity] }}</strong><small v-if="item.boundHeroId">🔒 {{ heroDefinition(item.boundHeroId,config)?.name }}</small><small v-if="equipmentOwner(state,item.id)">Надето</small><button v-else class="ship-button" :disabled="busy" @click="dispatch({type:'dismantle',ids:[item.id]})">Разобрать +{{ salvageValue(item,config) }} опыта</button><EquipmentRefinement :item="item" :state="state" :config="config" :busy="busy" :dispatch="dispatch" /></div></div>
<p v-if="!items.length">Нет вещей.</p></section></template>
