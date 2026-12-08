<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import { economyConfig,factionChestWindow,factionNames,heroDefinition,type SaveState,type Command } from '../../meta'
import type { GameDay,HeroGrantOutcome } from '../../core'
import { artUrl } from '../ship/layout'
import { formatInteger } from '../format-number'
const props=defineProps<{state:SaveState;day:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const window=computed(()=>factionChestWindow(props.day))
const bought=computed(()=>props.state.factionChest.eventId===window.value?.event.id?props.state.factionChest.bought:0)
const price=computed(()=>economyConfig.factionChest.prices[bought.value])
const pool=computed(()=>economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR'&&h.faction===window.value?.event.faction))
const working=ref(false),message=ref(''),confirmation=ref<{eventId:string;index:number;price:number}|null>(null),result=ref<HeroGrantOutcome|null>(null)
const resultHero=computed(()=>result.value?heroDefinition(result.value.id):undefined)
const shortDate=(day:string)=>`${day.slice(8)}.${day.slice(5,7)}.${day.slice(0,4)}`
function confirm(){if(!working.value&&!props.busy&&window.value?.active&&price.value!==undefined)confirmation.value={eventId:window.value.event.id,index:bought.value,price:price.value}}
async function open(){
 const quote=confirmation.value
 if(!quote||working.value||props.busy||!window.value?.active||window.value.event.id!==quote.eventId)return
 working.value=true;confirmation.value=null;message.value=''
 try{
  const ok=await props.dispatch({type:'faction-chest-buy',eventId:quote.eventId,index:quote.index})
  if(ok)result.value=props.state.lastSummon[0]??null
  else message.value='Сундук не открыт. Проверьте кристаллы и срок события.'
 }finally{working.value=false}
}
watch(()=>window.value?.event.id,()=>{confirmation.value=null;result.value=null})
</script>
<template>
 <section v-if="window" class="faction-chests" aria-label="Сундуки фракции">
  <header><img :src="artUrl('faction-'+window.event.faction)" alt="" width="40" height="40"><div><h3>Сундуки: {{ factionNames[window.event.faction] }}</h3><p class="ship-small">{{ shortDate(window.event.id) }} — {{ shortDate(window.event.end) }}</p></div></header>
  <p>{{ !window.active?'Начнётся через '+window.days+' дн.':window.days===1?'Последний день':'До конца: '+window.days+' дн.' }}</p>
  <template v-if="!window.active"><p>Цены сундуков:</p><p class="chest-prices">{{ economyConfig.factionChest.prices.map(formatInteger).join(' · ') }}</p></template>
  <template v-else>
   <div class="chest-offer"><img :src="artUrl('nav-chest')" alt="" width="70" height="70"><div><p>Куплено {{ bought }} из 5</p><p v-if="price!==undefined">Следующий: {{ formatInteger(price) }} кристаллов</p></div></div>
   <p v-if="bought>=5">Все сундуки открыты</p>
   <template v-else-if="price!==undefined">
    <button class="ship-button" :disabled="busy||working||state.balances.crystals<price" @click="confirm">Открыть · {{ formatInteger(price) }}</button>
    <p v-if="state.balances.crystals<price" class="ship-small">Не хватает {{ formatInteger(price-state.balances.crystals) }}</p>
   </template>
  </template>
  <p class="ship-small">Случайная SSR фракции, повторы возможны. Гарант призыва не меняется</p>
  <div class="faction-portraits"><div v-for="hero in pool" :key="hero.id"><img :src="artUrl('hero-'+hero.id+'-face')" :alt="hero.name" width="46" height="46"><small>{{ hero.name }}</small></div></div>
  <section v-if="confirmation" class="chest-confirm" aria-label="Подтверждение открытия"><p>Открыть сундук за {{ formatInteger(confirmation.price) }} кристаллов?</p><div><button class="ship-button" :disabled="working||busy" @click="open">Открыть</button><button class="ship-button" @click="confirmation=null">Отмена</button></div></section>
  <article v-if="resultHero&&result" class="summon-result summon-SSR chest-result" aria-label="Результат сундука"><img class="crew-portrait" :src="artUrl('hero-'+resultHero.id+'-face')" :alt="resultHero.name"><strong>{{ resultHero.name }} · SSR</strong><span>{{ {new:'Новая',star:'+1★',shard:'+1 Осколок'}[result.kind] }}</span></article>
  <p v-if="message" role="status">{{ message }}</p>
 </section>
</template>
<style scoped>
.faction-chests{display:grid;gap:9px}.faction-chests header,.chest-offer{display:flex;align-items:center;gap:10px}.faction-chests h3{font-size:17px}.faction-chests img{object-fit:contain}
.faction-portraits{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}.faction-portraits>div{display:grid;justify-items:center;min-width:0;gap:3px}.faction-portraits img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border:1px solid #eac66a;border-radius:7px}.faction-portraits small{font-size:9px;overflow-wrap:anywhere;text-align:center}
.faction-chests button{min-height:44px}.chest-prices{font-size:13px}.chest-confirm{padding:10px;border:1px solid #eac66a;border-radius:10px;display:grid;gap:8px}.chest-confirm>div{display:grid;grid-template-columns:1fr 1fr;gap:8px}.chest-result{grid-template-columns:50px 1fr;justify-items:start;align-items:center}.chest-result img{grid-row:span 2;width:48px;height:48px}
</style>
