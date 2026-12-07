<script setup lang="ts">
import { formatInteger } from '../format-number'
import { computed,ref } from 'vue'
import { towerReward, economyConfig, type SaveState, type Command } from '../../meta'
import type { GameDay } from '../../core'
import ScreenBackdrop from '../ScreenBackdrop.vue'
import ScreenHeader from '../ScreenHeader.vue'
const props=defineProps<{notice?:string;state:SaveState;day:GameDay;busy:boolean;openBoard:()=>boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const emit=defineEmits<{back:[];battle:[]}>()
const floor=computed(()=>props.state.towerFloor+1)
const wins=computed(()=>props.state.towerDay===props.day?props.state.towerWinsToday:0)
const reward=computed(()=>towerReward(floor.value,props.state.maxReachedChapter,undefined,props.day))
const invalid=ref(false)
function boardFight(){
  invalid.value=!props.openBoard()
}
async function fight() {
  if(await props.dispatch({type:'tower-battle',floor:floor.value}))emit('battle')
}
</script>
<template>
  <ScreenBackdrop art="bg-tower" />
  <ScreenHeader title="Башня Разлома" @back="emit('back')" />
  <section class="ship-placeholder">
    <h2 class="floor">Этаж {{ floor }}</h2>
    <p>Побед сегодня {{ wins }}/{{ economyConfig.tower.dailyWins }}</p>
    <p>Награда · {{ formatInteger(reward.essence) }} эссенции · {{ formatInteger(reward.credits) }} кредитов<span v-if="reward.crystals"> · {{ formatInteger(reward.crystals) }} 💎</span></p>
    <p>Этаж {{ Math.ceil(floor/10)*10 }} · +300 💎 · билет призыва в Трюм</p>
    <p>Этаж {{ Math.ceil(floor/50)*50 }} · {{ Math.ceil(floor/50)*50>=300?'мифическая вещь':'легендарный ящик в Трюм' }}</p>
    <p v-if="invalid" role="status">Проверьте состав экипажа.</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <button class="ship-button tower-fight" :disabled="busy||wins>=economyConfig.tower.dailyWins" @click="boardFight">{{ wins>=economyConfig.tower.dailyWins?'Завтра снова':'Бой' }}</button>
    <button class="ship-button tower-quick" :disabled="busy||wins>=economyConfig.tower.dailyWins" @click="fight">Быстрый бой</button>
  </section>
</template>
<style scoped>
.floor {font-size:2.5rem;line-height:1.15;margin:0 0 16px}
.tower-quick {width:100%;margin-top:8px}
.tower-fight {width:100%;min-height:60px;margin-top:20px;font-size:1.25rem;font-weight:700;background:var(--ship-accent);color:var(--ship-bg)}
</style>
