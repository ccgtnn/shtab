<script setup lang="ts">
import { formatSpeed,formatInteger } from '../format-number'
import { computed,ref,watch } from 'vue'
import { equipmentLevelCap,equipmentRefinement,equipmentSacrifices,heroDefinition,type Command,type EconomyConfig,type EquipmentItem,type SaveState } from '../../meta'
import { statNames } from './equipment-ui'

const props=defineProps<{item:EquipmentItem;state:SaveState;config:EconomyConfig;busy:boolean;dispatch:(cmd:Command)=>Promise<boolean>}>()
const choosing=ref(false)
const sacrificeId=ref('')
const next=computed(()=>equipmentRefinement(props.state,props.item,props.config))
const sacrifices=computed(()=>next.value?equipmentSacrifices(props.state,props.item):[])
const maxed=computed(()=>props.item.level===equipmentLevelCap(props.item,props.config))
const tiers=['','I','II','III','IV']
watch(()=>[props.item.id,props.item.tier],()=>{choosing.value=false;sacrificeId.value=''})

async function refine(){
  if(!next.value||!sacrifices.value.some(item=>item.id===sacrificeId.value))return
  if(await props.dispatch({type:'refine-equipment',itemId:props.item.id,sacrificeId:sacrificeId.value,targetTier:next.value.tier}))choosing.value=false
}
</script>

<template>
  <template v-if="next">
    <button v-if="!choosing" class="ship-button" :disabled="busy" @click="choosing=true">Повысить тир до {{ tiers[next.tier] }} · {{ formatInteger(next.equipXp) }} опыта</button>
    <div v-else class="equip-info">
      <p v-if="!maxed">Требуется заточка +{{ equipmentLevelCap(item,config) }}.</p>
      <p v-if="next.needsOwner">Наденьте вещь на героиню. На тире III вещь привяжется к ней.</p>
      <p v-else-if="next.tier===3">На тире III вещь привяжется к героине, на которой надета.</p>
      <p v-if="!sacrifices.length">Нужна ненадетая мифическая вещь того же слота.</p>
      <label v-else>Вещь в жертву
        <select v-model="sacrificeId" :disabled="busy">
          <option value="">Выберите вещь</option>
          <option v-for="s in sacrifices" :key="s.id" :value="s.id">
            {{ s.id }} · {{ s.faction }} · +{{ s.level }} · тир {{ tiers[s.tier]||'—' }}{{ s.boundHeroId?' · '+heroDefinition(s.boundHeroId,config)?.name:'' }}
          </option>
        </select>
      </label>
      <button class="ship-button" :disabled="busy||!maxed||next.needsOwner||!sacrifices.some(s=>s.id===sacrificeId)||state.equipment.equipXp<next.equipXp" @click="refine">
        Подтвердить · {{ statNames[item.slot] }} ×{{ formatSpeed(config.equipment.refinement.statGrowth) }} · {{ formatInteger(next.equipXp) }} опыта
      </button>
      <button class="ship-button" @click="choosing=false;sacrificeId=''">Отмена</button>
    </div>
  </template>
</template>
