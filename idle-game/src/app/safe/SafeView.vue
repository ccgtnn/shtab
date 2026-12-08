<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import { economyConfig,safeCapacity,safeUpgradeCost,safeSummary,safeGoodNight,type SaveState,type Command } from '../../meta'
import { dayOrdinal } from '../../core'
import type { GameFeed } from '../../infra'
import ScreenHeader from '../ScreenHeader.vue'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import CurrencyIcon from '../ship/CurrencyIcon.vue'
import { artUrl } from '../ship/layout'
import { formatInteger } from '../format-number'
const props=defineProps<{state:SaveState;feed:GameFeed|null;busy:boolean;dispatch:(c:Command)=>Promise<boolean>}>()
defineEmits<{back:[]}>()
const c=economyConfig.safe,safe=computed(()=>props.state.safe),working=ref(false),confirming=ref(false),amount=ref(0)
const capacity=computed(()=>safeCapacity(safe.value.level))
const limit=computed(()=>Math.max(0,Math.min(capacity.value-safe.value.principal,props.state.balances.crystals)))
watch(limit,n=>{amount.value=Math.min(amount.value,n)})
const summary=computed(()=>safeSummary(safe.value,props.feed,amount.value))
const accrued=computed(()=>summary.value.accruedCrystals)
const days=computed(()=>summary.value.days)
const targets=computed(()=>props.feed?.settings??{target_bedtime:'23:00',target_wake:'09:00'})
const clock=(value:string)=>value.slice(0,5).replace(/^0/,'')
const rateProgress=computed(()=>100*(safe.value.rate-c.minRate)/(c.maxRate-c.minRate))
const offers=computed(()=>([1,10] as const).map(levels=>({levels,cost:safeUpgradeCost(safe.value.level,levels)})))
const affordable=(cost:{credits:number;essence:number})=>props.state.balances.credits>=cost.credits&&props.state.balances.essence>=cost.essence
const night=computed(()=>{
 if(!props.feed)return ''
 const n=props.feed.today
 if(!n.sleep_logged)return 'Сон за сегодня ещё не записан'
 if(safeGoodNight(n))return safe.value.rate===c.maxRate?'Сегодня ночь вовремя. Ставка на максимуме':'Сегодня ночь вовремя: +1%'
 if(safe.value.rate===c.minRate)return 'Сегодня поздний сон. Ставка уже на минимуме'
 return safe.value.missed&&safe.value.lastNight!==null&&dayOrdinal(n.day)-dayOrdinal(safe.value.lastNight)===1?'Второй поздний сон подряд. Завтра ставка снизится на 1%':'Сегодня поздний сон. Один срыв прощается'
})
async function act(command:Command){
 if(working.value||props.busy||!props.feed)return
 working.value=true;confirming.value=false
 try{if(await props.dispatch(command)&&command.type==='safe-deposit')amount.value=0}finally{working.value=false}
}
</script>
<template>
 <section class="safe-view">
  <ScreenBackdrop art="bg-safe" />
  <ScreenHeader class="safe-header" title="Сейф режима" :disabled="working" @back="$emit('back')" />
  <p v-if="!feed" class="safe-card" role="status">Нужна связь со Штабом</p>
  <template v-else>
   <section class="safe-card safe-rate" aria-label="Ставка сейфа">
    <h2>Ставка {{ safe.rate }}% в неделю</h2>
    <div class="safe-rate-meter" role="meter" :aria-valuemin="c.minRate" :aria-valuemax="c.maxRate" :aria-valuenow="safe.rate" :aria-valuetext="safe.rate+'% в неделю'" aria-label="Недельная ставка" :style="{'--rate-progress':rateProgress+'%'}"><span/><i/></div>
    <div class="rate-scale"><span>{{ c.minRate }}%</span><span>{{ c.maxRate }}%</span></div>
    <p class="safe-night">{{ night }}</p>
    <small>Отбой до {{ clock(targets.target_bedtime) }}, подъём до {{ clock(targets.target_wake) }}</small>
    <small>Ночь вовремя +1%. Один срыв прощается, второй подряд −1%</small>
   </section>
   <section class="safe-card safe-deposit" aria-label="Вклад">
    <strong>Вклад {{ formatInteger(safe.principal) }} из {{ formatInteger(capacity) }}</strong>
    <template v-if="safe.principal>0"><p>Начислено за неделю: {{ formatInteger(accrued) }}</p><p v-if="days!==null">Выплата через {{ days }} дн.</p></template>
   </section>
   <button v-if="safe.ready>0" class="ship-button safe-gold safe-collect" :disabled="busy||working" @click="act({type:'safe-collect',expectedReady:safe.ready})">Забрать {{ formatInteger(safe.ready) }}</button>
   <section v-if="safe.principal<capacity" class="safe-card safe-top-up">
    <label>Пополнить на {{ formatInteger(amount) }}<input type="range" min="0" :max="limit" step="1" :value="amount" :disabled="busy||working||!limit" aria-label="Сумма вклада" @input="amount=Number(($event.target as HTMLInputElement).value)"></label>
    <div class="safe-actions"><button class="ship-button safe-secondary" :disabled="busy||working||!limit" @click="amount=Math.min(limit,amount+500)">+500</button><button class="ship-button safe-secondary" :disabled="busy||working||!limit" @click="amount=limit">Максимум</button></div>
    <p class="safe-muted">За неделю примерно +{{ formatInteger(summary.weekly) }}</p>
    <button class="ship-button safe-gold" :disabled="busy||working||amount<1" @click="act({type:'safe-deposit',amount,expectedPrincipal:safe.principal})">Положить {{ formatInteger(amount) }}</button>
   </section>
   <section class="safe-card safe-upgrade" aria-label="Прокачка сейфа">
    <div class="safe-upgrade-heading"><img :src="artUrl('nav-safe')" alt="" width="64" height="64"><div><h2>Прокачка сейфа</h2><p>Уровень {{ safe.level }} из {{ c.maxLevel }}</p></div></div>
    <progress :value="safe.level" :max="c.maxLevel" aria-label="Уровень сейфа" />
    <template v-if="safe.level<c.maxLevel">
     <p>Вместимость {{ formatInteger(capacity) }} → {{ formatInteger(safeCapacity(safe.level+1)) }}</p>
     <div class="safe-actions">
      <template v-for="offer in offers" :key="offer.levels">
       <button v-if="offer.cost" class="ship-button safe-upgrade-button safe-secondary" :disabled="busy||working||!affordable(offer.cost)" @click="act({type:'safe-upgrade',levels:offer.levels,expectedLevel:safe.level})">
        <strong>{{ offer.levels===1?'Улучшить':'×10' }}</strong>
        <span class="safe-price" :class="{'safe-missing':state.balances.credits<offer.cost.credits}"><CurrencyIcon currency="credits"/><span>{{ formatInteger(offer.cost.credits) }}<span class="safe-sr"> кредитов</span></span></span>
        <span v-if="offer.cost.essence>0" class="safe-price" :class="{'safe-missing':state.balances.essence<offer.cost.essence}"><CurrencyIcon currency="essence"/><span>{{ formatInteger(offer.cost.essence) }}<span class="safe-sr"> эссенции</span></span></span>
       </button>
      </template>
     </div>
    </template>
    <template v-else><strong>Максимальный уровень</strong><p>Вместимость {{ formatInteger(capacity) }}</p></template>
   </section>
   <button v-if="safe.principal>0&&!confirming" class="ship-button safe-withdraw" :disabled="busy||working" @click="confirming=true">Снять вклад</button>
   <section v-if="confirming" class="safe-card" aria-label="Подтверждение снятия"><p>Вернётся {{ formatInteger(safe.principal) }}. Начисленные {{ formatInteger(accrued) }} сгорят. Ставка останется</p><div class="safe-actions"><button class="ship-button safe-secondary" :disabled="busy||working" @click="act({type:'safe-withdraw',expectedPrincipal:safe.principal})">Снять</button><button class="ship-button safe-secondary" @click="confirming=false">Отмена</button></div></section>
  </template>
 </section>
</template>
<style scoped>
.safe-view{display:grid;gap:12px;color:#f3efdf;padding-bottom:12px}.safe-header{padding:8px;border-radius:14px;background:#101a2de8}.safe-view h2,.safe-view p{margin:0}.safe-view h2{font-size:22px;line-height:1.25;color:#f2dda5}.safe-card{display:grid;gap:10px;padding:16px;background:linear-gradient(150deg,#1c2a3af2,#101a29f5);border:1px solid #b6a06e80;border-radius:16px;box-shadow:0 6px 18px #0004}.safe-rate small,.safe-muted{color:#d2d8df;font-size:12px;line-height:1.5}.safe-night{font-size:14px;line-height:1.5}.safe-rate-meter{position:relative;height:10px;margin:6px 7px 0;background:#080f1b;border:1px solid #807a63;border-radius:20px}.safe-rate-meter span{display:block;width:var(--rate-progress);height:100%;border-radius:inherit;background:linear-gradient(90deg,#ebe5c9,#d3ac53)}.safe-rate-meter i{position:absolute;left:var(--rate-progress);top:50%;width:14px;height:14px;border-radius:50%;transform:translate(-50%,-50%);background:#f6e7b7;border:1px solid #c5a467;box-shadow:0 0 10px #e9d8a36b}.rate-scale{display:flex;justify-content:space-between;font-size:12px;color:#f2dda5}.safe-deposit strong{font-size:18px}.safe-deposit p{font-size:14px}.safe-actions{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.safe-view button{min-height:44px}.safe-view input{display:block;width:100%;min-height:44px;accent-color:#dec780}.safe-view .safe-secondary{border:1px solid #c5ab6d;background:#253347;color:#f3e1af}.safe-view .safe-gold{border:1px solid #f7e3a5;background:linear-gradient(#f5df99,#c89a4a);color:#251900;font-weight:700}.safe-view .safe-gold:disabled{background:#776c4b;color:#ddd4bd;opacity:1}.safe-upgrade-heading{display:flex;align-items:center;gap:10px}.safe-upgrade-heading img{object-fit:contain}.safe-upgrade-heading h2{font-size:20px}.safe-upgrade-heading p{font-size:14px;color:#d2d8df;margin-top:4px}.safe-upgrade progress{width:100%;height:10px;accent-color:#dfc480}.safe-upgrade-button{display:flex;flex-direction:column;gap:6px;padding:10px 4px}.safe-view .safe-upgrade-button:disabled{opacity:1;border-color:#676b70;color:#c6cbd2;background:#1c2736;cursor:default}.safe-price{display:flex;align-items:center;justify-content:center;gap:4px;font-size:13px;white-space:nowrap}.safe-price :deep(img){width:20px;height:20px}.safe-view .safe-missing{color:#ff9595}.safe-withdraw{background:#101a29e8;color:#c4cbd4;font-size:14px;border:1px solid #5e6976}.safe-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
</style>
