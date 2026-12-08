<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import { economyConfig,safeSummary,safeGoodNight,type SaveState,type Command } from '../../meta'
import type { GameFeed } from '../../infra'
import ScreenHeader from '../ScreenHeader.vue'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import { formatInteger } from '../format-number'
const props=defineProps<{state:SaveState;feed:GameFeed|null;busy:boolean;dispatch:(c:Command)=>Promise<boolean>}>()
defineEmits<{back:[]}>()
const c=economyConfig.safe,safe=computed(()=>props.state.safe),working=ref(false),confirming=ref(false),amount=ref(0)
const limit=computed(()=>Math.max(0,Math.min(c.maxPrincipal-safe.value.principal,props.state.balances.crystals)))
watch(limit,n=>{amount.value=Math.min(amount.value||n,n)},{immediate:true})
const summary=computed(()=>safeSummary(safe.value,props.feed,amount.value))
const accrued=computed(()=>summary.value.accruedCrystals)
const days=computed(()=>summary.value.days)
const targets=computed(()=>props.feed?.settings??{target_bedtime:'23:00',target_wake:'09:00'})
const clock=(value:string)=>value.slice(0,5).replace(/^0/,'')
const night=computed(()=>{
 if(!props.feed)return ''
 const n=props.feed.today
 if(!n.sleep_logged)return 'Сон за сегодня ещё не записан'
 if(safeGoodNight(n))return safe.value.rate===c.maxRate?'Ночь вовремя: Максимум':'Ночь вовремя: +1%'
 return safe.value.rate===c.minRate?'Поздняя ночь: Минимум':'Завтра ставка снизится на 1%'
})
const previous=computed(()=>{
 if(!props.feed||safe.value.lastNight!==props.feed.yesterday.day)return ''
 return safeGoodNight(props.feed.yesterday)?(safe.value.rate===c.maxRate?'Максимум':'Ночь вовремя: +1%'):(safe.value.rate===c.minRate?'Минимум':'Поздняя ночь: −1%')
})
async function act(command:Command){
 if(working.value||props.busy||!props.feed)return
 working.value=true;confirming.value=false
 try{await props.dispatch(command)}finally{working.value=false}
}
</script>
<template>
 <section class="safe-view">
  <ScreenBackdrop art="bg-cargo" />
  <ScreenHeader title="Сейф режима" :disabled="working" @back="$emit('back')" />
  <p v-if="!feed" role="status">Нужна связь со Штабом</p>
  <template v-else>
   <h2>Ставка {{ safe.rate }}% в неделю</h2>
   <meter :min="c.minRate" :max="c.maxRate" :value="safe.rate" aria-label="Недельная ставка" /><div class="rate-scale"><span>{{ c.minRate }}%</span><span>{{ c.maxRate }}%</span></div>
   <p>{{ night }}</p><small v-if="previous" class="ship-small">Последняя учтённая ночь: {{ previous }}</small>
   <p class="ship-small">Отбой до {{ clock(targets.target_bedtime) }}, подъём до {{ clock(targets.target_wake) }}</p>
   <div class="safe-card"><strong>Вклад: {{ formatInteger(safe.principal) }} из {{ formatInteger(c.maxPrincipal) }}</strong><p>Начислено за неделю: {{ formatInteger(accrued) }}</p><p v-if="days!==null">Выплата через {{ days }} дн.</p></div>
   <section v-if="safe.principal<c.maxPrincipal" class="safe-card">
    <label>Пополнить на {{ formatInteger(amount) }}<input type="range" min="0" :max="limit" step="100" :value="amount" :disabled="busy||working||!limit" aria-label="Сумма вклада" @input="amount=Number(($event.target as HTMLInputElement).value)"></label>
    <div class="safe-actions"><button class="ship-button" :disabled="busy||working||!limit" @click="amount=Math.min(limit,amount+500)">+500</button><button class="ship-button" :disabled="busy||working||!limit" @click="amount=limit">Максимум</button></div>
    <p class="ship-small">За неделю примерно +{{ formatInteger(summary.weekly) }}</p>
    <button class="ship-button" :disabled="busy||working||amount<1" @click="act({type:'safe-deposit',amount,expectedPrincipal:safe.principal})">Положить {{ formatInteger(amount) }}</button>
   </section>
   <button v-if="safe.ready>0" class="ship-button safe-collect" :disabled="busy||working" @click="act({type:'safe-collect',expectedReady:safe.ready})">Забрать {{ formatInteger(safe.ready) }}</button>
   <button v-if="safe.principal>0&&!confirming" class="ship-button" :disabled="busy||working" @click="confirming=true">Снять вклад</button>
   <section v-if="confirming" class="safe-card" aria-label="Подтверждение снятия"><p>Вернётся {{ formatInteger(safe.principal) }}. Начисленные {{ formatInteger(accrued) }} сгорят. Ставка останется</p><div class="safe-actions"><button class="ship-button" :disabled="busy||working" @click="act({type:'safe-withdraw',expectedPrincipal:safe.principal})">Снять</button><button class="ship-button" @click="confirming=false">Отмена</button></div></section>
   <small class="ship-small">Ночь вовремя +1%, поздняя или незаписанная −1%</small>
  </template>
 </section>
</template>
<style scoped>
.safe-view{display:grid;gap:10px}.safe-view h2,.safe-view p{margin:0}.safe-view h2{font-size:24px}.safe-view meter{width:100%;height:10px}.rate-scale{display:flex;justify-content:space-between;font-size:12px;margin-top:-6px;color:#aeb8c5}.safe-card{display:grid;gap:8px;padding:12px;background:var(--ship-card);border-radius:12px}.safe-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.safe-view button{min-height:44px}.safe-view input{display:block;width:100%;min-height:44px;accent-color:var(--ship-accent)}.safe-collect{background:linear-gradient(#f5df99,#c58a2f);color:#251900;font-weight:700}
</style>
