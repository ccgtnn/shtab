<script setup lang="ts">
import { formatInteger } from '../format-number'
import { computed } from 'vue'
import { resonanceCap,resonanceUpgrade,type Command,type EconomyConfig,type SaveState } from '../../meta'
import ScreenHeader from '../ScreenHeader.vue'
import CurrencyIcon from '../ship/CurrencyIcon.vue'

const props=defineProps<{state:SaveState;config:EconomyConfig;busy:boolean;dispatch:(cmd:Command)=>Promise<boolean>}>()
defineEmits<{back:[]}>()
const cap=computed(()=>resonanceCap(props.state,props.config))
const upgrades=computed(()=>([1,10] as const).map(count=>({count,quote:resonanceUpgrade(props.state,count,props.config)})))
const currencies=[['credits','Кредиты'],['heroXp','Опыт героинь'],['essence','Эссенция']] as const
const format=(n:number)=>formatInteger(n)
</script>

<template>
  <section class="crew-view">
    <ScreenHeader title="Резонанс" @back="$emit('back')" />
    <article class="ship-placeholder">
      <h3>Уровень {{ state.resonanceLevel }} / {{ cap.cap }}</h3>
      <p>Героини в отряде с собственным уровнем ниже Резонанса получают его уровень в бою.</p>
      <dl class="ship-feed">
        <dt>Базовый потолок</dt><dd>{{ cap.base }}</dd>
        <dt>Героини в коллекции</dt><dd>+{{ cap.collection }}</dd>
        <dt>Максимум звёзд</dt><dd>+{{ cap.maxStars }}</dd>
        <dt>Дополнительно за SSR с максимумом звёзд</dt><dd>+{{ cap.maxSsr }}</dd>
      </dl>
    </article>
    <p v-if="!upgrades[0]?.quote">Достигнут потолок Резонанса.</p>
    <article v-for="{count,quote} in upgrades" v-show="quote&&(count===1||quote.levels>1)" :key="count" class="ship-placeholder">
      <template v-if="quote">
        <h3>До уровня {{ quote.target }}</h3>
        <dl class="ship-feed">
          <template v-for="[key,label] in currencies" :key="key">
            <dt><CurrencyIcon :currency="key" /> {{ label }}</dt><dd>{{ format(quote.cost[key]) }}</dd>
          </template>
        </dl>
        <button type="button" class="ship-button" :disabled="busy||!quote.affordable" @click="dispatch({type:'resonance-upgrade',levels:count})">
          Повысить<template v-if="count>1"> ×{{ quote.levels }}</template>
        </button>
      </template>
    </article>
  </section>
</template>
