<script setup lang="ts">
import { formatInteger,formatDecimal } from '../format-number'
import { computed,onMounted,ref } from 'vue'
import { compartmentEffect,upgradeCost,economyConfig,type SaveState,type CompartmentId } from '../../meta'
import { shipBands } from './layout'
import CurrencyIcon from './CurrencyIcon.vue'
const props=defineProps<{state:SaveState;id:CompartmentId;busy:boolean}>()
const emit=defineEmits<{close:[];upgrade:[id:CompartmentId]}>()
const title=computed(()=>shipBands.find(b=>b.id===props.id)?.label)
const cost=computed(()=>upgradeCost(props.state,props.id,economyConfig))
const shortfall=computed(()=>cost.value?[
  ...(props.state.balances.credits<cost.value.credits?['кредиты: '+formatInteger(cost.value.credits-props.state.balances.credits)]:[]),
  ...(props.state.balances.essence<cost.value.essence?['эссенция: '+formatInteger(cost.value.essence-props.state.balances.essence)]:[]),
]:[])
const labels:Record<CompartmentId,string>={bridge:'Кристаллы за первое прохождение',synchronizer:'Потолок Нейросинхрона',armory:'Атака отряда',cabins:'Стоимость уровней героинь',reactor:'Стартовая энергия',storage:'Лимит AFK',engines:'Базовый AFK за сутки'}
const format=(value:number)=>{
  const percent=props.id==='bridge'||props.id==='synchronizer'||props.id==='armory'||props.id==='cabins'
  const n=formatDecimal(percent?value*100:value)
  return props.id==='cabins'?'−'+n+'%':percent?'+'+n+'%':props.id==='reactor'?'+'+n:n+' ч'
}
const effect=computed(()=>{
  const level=props.state.compartments[props.id]
  const current=format(compartmentEffect(props.id,level))
  return labels[props.id]+': '+current+(level<economyConfig.ship.maxLevel?' → '+format(compartmentEffect(props.id,level+1)):'')
})
const closeButton=ref<HTMLElement|null>(null)
onMounted(()=>closeButton.value?.focus())
function upgrade(){if(cost.value&&!props.busy&&!shortfall.value.length)emit('upgrade',props.id)}
</script>
<template>
  <div class="compartment-backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <section class="compartment-sheet" role="dialog" aria-modal="true" aria-labelledby="compartment-title">
      <div class="compartment-heading">
        <h2 id="compartment-title">{{ title }}</h2>
        <button ref="closeButton" type="button" class="ship-button" aria-label="Закрыть" @click="emit('close')">×</button>
      </div>
      <p>Уровень {{ state.compartments[id] }}/{{ economyConfig.ship.maxLevel }}</p>
      <p>{{ effect }}</p>
      <template v-if="cost">
        <p>Цена следующего уровня</p>
        <div class="compartment-price">
          <span><CurrencyIcon currency="credits" />{{ formatInteger(cost.credits) }} <span class="ship-small">кредитов</span></span>
          <span v-if="cost.essence"><CurrencyIcon currency="essence" />{{ formatInteger(cost.essence) }} <span class="ship-small">эссенции</span></span>
        </div>
        <p v-if="shortfall.length" class="ship-warning">Не хватает: {{ shortfall.join(', ') }}</p>
        <button type="button" class="ship-button" :disabled="busy||shortfall.length>0" @click="upgrade">Улучшить</button>
      </template>
      <p v-else>Максимальный уровень</p>
    </section>
  </div>
</template>
