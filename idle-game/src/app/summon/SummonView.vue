<script setup lang="ts">
import { isSummonOnly,availableBeyond } from '../../meta'
import { formatInteger,formatDecimal } from '../format-number'
import ScreenHeader from '../ScreenHeader.vue'
import { computed,ref,watch,onBeforeUnmount } from 'vue'
import { economyConfig,heroDefinition,factionChestWindow,type SaveState,type Command } from '../../meta'
import '../crew/crew.css'
import { artUrl } from '../ship/layout'
import './summon.css'
import FactionChests from './FactionChests.vue'
import type { GameDay } from '../../core'
const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;notice?:string;day?:GameDay;initialTab?:'summon'|'chests'}>()
defineEmits<{back:[]}>()
const c=economyConfig.summon
const chestWindow=computed(()=>props.day?factionChestWindow(props.day):null)
const tab=ref<'summon'|'shop'|'chests'>(props.initialTab==='chests'&&chestWindow.value?'chests':'summon')
watch(chestWindow,(value,old)=>{if(tab.value==='chests'&&(!value||old?.active&&(!value.active||value.event.id!==old.event.id)))tab.value='summon'})
const working=ref(false),message=ref('')
const ssrs=economyConfig.heroes.catalog.filter(h=>h.rarity==='SSR'&&!isSummonOnly(h.id))
const factions=[{id:'aurora',name:'Аврора'},{id:'abyss',name:'Бездна'},{id:'forge',name:'Кузня'},{id:'nebula',name:'Туманность'}] as const
const wishes=computed(()=>ssrs.filter(h=>props.state.wishlist.includes(h.id)))
const results=computed(()=>props.state.lastSummon.flatMap((result,index)=>{
  const hero=heroDefinition(result.id)
  return hero?[{hero,kind:result.kind,index}]:[]
}))
const labels={new:'Новая',star:'+1★',shard:'+1 Осколок'}
const shown=ref(results.value.length)
let timer:ReturnType<typeof globalThis.setInterval>|undefined
const stop=()=>{if(timer!==undefined)globalThis.clearInterval(timer);timer=undefined}
const skip=()=>{stop();shown.value=results.value.length}
const revealing=computed(()=>shown.value<results.value.length)
const locked=computed(()=>props.busy||working.value||revealing.value)
watch(()=>JSON.stringify([props.state.summonRng,props.state.lastSummon]),()=>{
  stop()
  if(tab.value!=='summon'||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches){skip();return}
  shown.value=0
  if(!results.value.length)return
  shown.value=1
  if(shown.value<results.value.length)timer=globalThis.setInterval(()=>{
    shown.value++
    if(shown.value>=results.value.length)skip()
  },180)
})
onBeforeUnmount(stop)
async function act(command:Command){
  if(locked.value)return
  working.value=true;message.value=''
  try{const ok=await props.dispatch(command)
    if(ok&&command.type==='shard-buy')message.value='Покупка обработана. Проверьте экипаж.'
  }finally{working.value=false}
}
function toggle(id:string){
  const ids=props.state.wishlist
  if(ids.includes(id))void act({type:'wishlist-set',ids:ids.filter(x=>x!==id)})
  else if(ids.length<c.wishlistLimit)void act({type:'wishlist-set',ids:[...ids,id]})
}
</script>
<template>
  <section class="summon-view" :style="{backgroundImage:'linear-gradient(to bottom, transparent, #111722 60%), url('+artUrl('summon-bg')+')'}">
    <ScreenHeader title="Призыв" :disabled="working" @back="$emit('back')" />
    <p>Кристаллы: {{ formatInteger(state.balances.crystals) }} · Осколки: {{ formatInteger(state.shards) }}</p>
    <div class="summon-tabs" :class="{'has-chests':chestWindow}" aria-label="Разделы призыва">
      <button class="ship-button" :aria-pressed="tab==='summon'" @click="tab='summon'">Призыв</button>
      <button class="ship-button" :aria-pressed="tab==='shop'" @click="skip();tab='shop'">Лавка Осколков</button>
      <button v-if="chestWindow" class="ship-button" :aria-pressed="tab==='chests'" @click="skip();tab='chests'">Сундуки</button>
    </div>
    <template v-if="tab==='summon'">
      <p>Обычная SSR гарантирована через {{ c.pityLimit-state.summonPity }} призывов</p>
      <p class="ship-small">R {{ formatDecimal((c.chances.R+(availableBeyond(state.maxReachedChapter).length?0:c.chances.beyond))*100) }}% · SR {{ formatDecimal(c.chances.SR*100) }}% · SSR {{ formatDecimal(c.chances.SSR*100) }}% <span v-if="availableBeyond(state.maxReachedChapter).length">· Таинства 0,5%</span> (до гаранта)</p>
      <button v-if="!state.starterSummonUsed" class="ship-button" :disabled="locked" @click="act({type:'summon-starter'})">Бесплатный стартовый призыв ×10</button>
      <button v-if="state.freeSummons>0" class="ship-button" :disabled="locked" @click="act({type:'summon-free'})">Бесплатный призыв · {{ state.freeSummons }}</button>
      <div class="summon-tabs">
        <button class="ship-button" :disabled="locked||state.balances.crystals<c.singleCost" @click="act({type:'summon-1'})">×1 · {{ formatInteger(c.singleCost) }}</button>
        <button class="ship-button" :disabled="locked||state.balances.crystals<c.batchCost" @click="act({type:'summon-10'})">×10 · {{ formatInteger(c.batchCost) }}</button>
      </div>
      <section class="ship-placeholder summon-wishlist">
        <h3>Список желаемых ({{ state.wishlist.length }}/{{ c.wishlistLimit }})</h3>
        <p class="ship-small">При SSR: {{ c.wishlistChance*100 }}% — из списка, иначе из всех SSR.</p>
        <div v-if="wishes.length" class="wishlist-selected" aria-label="Выбранные героини">
          <button v-for="hero in wishes" :key="hero.id" class="ship-button" :disabled="locked" @click="toggle(hero.id)">{{ hero.name }} ×</button>
        </div>
        <section v-for="faction in factions" :key="faction.id" class="wishlist-faction" :aria-label="faction.name">
          <h4><img :src="artUrl('faction-'+faction.id)" alt="">{{ faction.name }}</h4>
          <div class="wishlist-grid">
            <button v-for="hero in ssrs.filter(h=>h.faction===faction.id)" :key="hero.id" :data-hero="hero.id" class="ship-button" :aria-pressed="state.wishlist.includes(hero.id)" :disabled="locked||(!state.wishlist.includes(hero.id)&&state.wishlist.length>=c.wishlistLimit)" @click="toggle(hero.id)">{{ hero.name }} {{ state.wishlist.includes(hero.id)?'✓':'' }}</button>
          </div>
        </section>
      </section>
      <section v-if="results.length" aria-label="Результат призыва">
        <h3>Последний призыв</h3>
        <button v-if="revealing" class="ship-button" @click="skip">Пропустить</button>
        <div class="summon-grid" aria-live="polite">
          <article v-for="item in results.slice(0,shown)" :key="item.index" class="summon-result" :class="'summon-'+item.hero.rarity">
            <img class="crew-portrait" :class="{'beyond-face':isSummonOnly(item.hero.id)}" :src="artUrl('hero-'+item.hero.id+'-face')" alt="">
            <strong>{{ item.hero.name }}</strong><span>{{ item.hero.rarity }}</span><span>{{ labels[item.kind] }}</span>
          </article>
        </div>
      </section>
    </template>
    <FactionChests v-else-if="tab==='chests'&&day" :state="state" :day="day" :busy="busy||working" :dispatch="dispatch" />
    <template v-else>
      <h3>Лавка Осколков</h3>
      <p v-if="!wishes.length">Добавьте SSR в список желаемых, чтобы открыть покупку.</p>
      <article v-for="hero in wishes" :key="hero.id" class="ship-placeholder summon-wishlist">
        <strong>{{ hero.name }} · SSR</strong>
        <button class="ship-button" :disabled="locked||state.shards<c.shardCost" @click="act({type:'shard-buy',id:hero.id})">Купить · {{ formatInteger(c.shardCost) }} Осколков</button>
      </article>
    </template>
    <p v-if="message||notice" role="status">{{ message||notice }}</p>
  </section>
</template>

<style scoped>
.summon-tabs.has-chests{grid-template-columns:repeat(3,minmax(0,1fr))}.summon-tabs.has-chests button{font-size:12px;padding:7px 3px;min-height:44px}
.wishlist-selected{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}
.wishlist-faction h4{display:flex;align-items:center;gap:6px;margin:14px 0 6px}
.wishlist-faction h4 img{width:24px;height:24px;object-fit:contain}
.wishlist-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
.wishlist-grid .ship-button{padding:8px 3px;min-width:0;font-size:12px}
</style>
