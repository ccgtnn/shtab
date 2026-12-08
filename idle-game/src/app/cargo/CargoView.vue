<script setup lang="ts">
import { formatInteger } from '../format-number'
import { computed,ref } from 'vue'
import { currencies,cloneState,itemDefinition,isGiftId,heroDefinition,type SaveState,type Command } from '../../meta'
import { artUrl } from '../ship/layout'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
import SsrPicker from '../crew/SsrPicker.vue'
import GiftsDialog from './GiftsDialog.vue'
import { giftEntries } from './gifts'
import EquipmentRewards from '../crew/EquipmentRewards.vue'
const props=defineProps<{state:SaveState;busy:boolean;dispatch:(command:Command)=>Promise<boolean>;notice?:string}>()
defineEmits<{back:[]}>()
const selected=ref<string|null>(null),working=ref(false),chooseCount=ref(0)
const lines=ref<string[]>([]),drops=ref<SaveState['equipment']['lastDrops']>([]),showRewards=ref(false)
const entries=computed(()=>{
 const gifts=giftEntries(props.state),count=gifts.reduce((sum,gift)=>sum+gift.count,0)
 const other=Object.entries(props.state.inventory).filter(([id])=>!isGiftId(id)).map(([id,count])=>({id,count,definition:itemDefinition(id)!}))
 return count?[{id:'gifts',count,definition:{...itemDefinition('gift')!,name:'Подарки'}},...other]:other
})
const current=computed(()=>selected.value?entries.value.find(e=>e.id===selected.value):undefined)
const currencyNames={credits:'Кредиты',heroXp:'Опыт',essence:'Эссенция',crystals:'Кристаллы'}
async function open(count:number,heroId?:string,giftId?:string) {
 const id=giftId??selected.value
 if(!id||props.busy||working.value)return
 if(id==='ssr-token'&&!heroId){chooseCount.value=count;return}
 const before=cloneState(props.state)
 working.value=true
 try {
  if(!await props.dispatch(id==='gifts'?{type:'open-gifts'}:{type:'open-item',itemId:id,count,...(heroId?{heroId}:{})}))return
  const after=props.state
  lines.value=currencies.flatMap(key=>{
   const amount=after.balances[key]-before.balances[key]
   return amount>0?[currencyNames[key]+' +'+formatInteger(amount)]:[]
  })
  if(after.freeSummons>before.freeSummons)lines.value.push('Бесплатные призывы +'+(after.freeSummons-before.freeSummons))
  for(const [itemId,quantity] of Object.entries(after.inventory)){
   const gained=quantity-(before.inventory[itemId]??0)
   if(gained>0)lines.value.push((itemDefinition(itemId)?.name??itemId)+' ×'+gained)
  }
  if(heroId)lines.value.push((heroDefinition(heroId)?.name??heroId)+' ×'+count)
  drops.value=after.equipment.lastDrops.map(drop=>({...drop,item:{...drop.item}}))
  chooseCount.value=0
  showRewards.value=true
 } finally {working.value=false}
}
function closeRewards(){showRewards.value=false;selected.value=null}
</script>
<template>
  <ScreenBackdrop art="bg-cargo" />
  <ScreenHeader title="Трюм" @back="$emit('back')" />
  <p v-if="!entries.length" class="ship-placeholder">В Трюме пока пусто.</p>
  <div v-if="entries.length" class="cargo-grid">
    <button v-for="item in entries" :key="item.id" class="ship-button cargo-item" :disabled="busy||working" @click="selected=item.id">
      <img :src="artUrl(item.definition.icon)" alt="" width="80" height="80">
      <strong>{{ item.definition.name }}</strong><span>×{{ item.count }}</span>
    </button>
  </div>
  <GiftsDialog v-if="current?.id==='gifts'&&!showRewards" :state="state" :busy="busy||working" :notice="notice" @close="selected=null" @open="open(1,undefined,$event)" @all="open(current.count)" />
  <div v-if="current&&current.id!=='gifts'&&!showRewards&&!chooseCount" class="cargo-overlay" @click.self="!working&&(selected=null)">
    <section class="ship-placeholder cargo-dialog" role="dialog" aria-modal="true" :aria-label="current.definition.name">
      <img :src="artUrl(current.definition.icon)" alt="" width="128" height="128">
      <h3>{{ current.definition.name }} ×{{ current.count }}</h3><p>{{ current.definition.description }}</p>
      <button class="ship-button" :disabled="busy||working" @click="open(1)">Открыть</button>
      <button v-if="current.count>1" class="ship-button" :disabled="busy||working" @click="open(current.count)">Открыть все</button>
      <p v-if="notice" role="status">{{ notice }}</p>
      <button class="ship-button" :disabled="working" @click="selected=null">Закрыть</button>
    </section>
  </div>
  <SsrPicker v-if="chooseCount" :state="state" :busy="busy||working" :count="chooseCount" @choose="open(chooseCount,$event)" @close="chooseCount=0" />
  <div v-if="showRewards" class="cargo-overlay">
    <section class="ship-placeholder cargo-dialog cargo-opening" role="dialog" aria-modal="true" aria-label="Награды">
      <div class="opening-box" aria-hidden="true">
        <img class="opening-base" :src="artUrl(itemDefinition(selected??'gift')?.icon??'season-gift')" alt="" width="128" height="128">
        <img class="opening-lid" :src="artUrl(itemDefinition(selected??'gift')?.icon??'season-gift')" alt="" width="128" height="128">
      </div>
      <h3>Получено</h3>
      <p v-for="(line,index) in lines" :key="line" class="cargo-reward" :style="{'--reward-delay':(550+index*90)+'ms'}">{{ line }}</p>
      <EquipmentRewards :drops="drops" :reveal-delay-ms="550+lines.length*90" />
      <button class="ship-button" @click="closeRewards">Готово</button>
    </section>
  </div>
</template>
<style scoped>
.cargo-grid {padding:12px;background:rgba(17,23,34,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);border-radius:var(--ship-radius);display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.cargo-item {display:grid;justify-items:center;gap:6px;min-width:0;padding:10px 4px;font-size:12px}
.cargo-item img {object-fit:contain;max-width:100%}
.cargo-overlay {position:fixed;inset:0;z-index:50;background:#000b;display:grid;place-items:center;padding:16px}
.cargo-dialog {display:grid;justify-items:center;gap:10px;width:min(100%,400px);max-height:85vh;overflow:auto;background:var(--ship-bg)}
.cargo-dialog h3,.cargo-dialog p {margin:0}
.opening-box {position:relative;width:128px;height:128px;animation:box-open .45s ease-out}
.opening-box img {position:absolute;inset:0;object-fit:contain}
.opening-base {clip-path:inset(45% 0 0)}
.opening-lid {clip-path:inset(0 0 55%);animation:lid-open .45s ease-out forwards;transform-origin:20% 45%}
@keyframes lid-open {from{transform:translateY(0) rotate(0)}to{transform:translateY(-14px) rotate(-18deg)}}
.cargo-reward {animation:reward-appear .25s both;animation-delay:var(--reward-delay)}
@keyframes box-open {0%{transform:scale(.65) rotate(-12deg)}55%{transform:scale(1.15) rotate(8deg)}100%{transform:scale(1) rotate(0)}}
@keyframes reward-appear {from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){.opening-box,.opening-lid,.cargo-reward {animation:none}}
</style>
