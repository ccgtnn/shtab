<script setup lang="ts">
import { computed } from 'vue'
import { towerReward, economyConfig, type SaveState, type Command } from '../../meta'
import type { GameDay } from '../../core'
import ScreenHeader from '../ScreenHeader.vue'
const props=defineProps<{notice?:string;state:SaveState;day:GameDay;busy:boolean;dispatch:(command:Command)=>Promise<boolean>}>()
const emit=defineEmits<{back:[];battle:[]}>()
const floor=computed(()=>props.state.towerFloor+1)
const wins=computed(()=>props.state.towerDay===props.day?props.state.towerWinsToday:0)
const reward=computed(()=>towerReward(floor.value,props.state.maxReachedChapter,undefined,props.day))
async function fight() {
  if(await props.dispatch({type:'tower-battle',floor:floor.value}))emit('battle')
}
</script>
<template>
  <ScreenHeader title="Башня Разлома" @back="emit('back')" />
  <section class="ship-placeholder">
    <h2 class="floor">Этаж {{ floor }}</h2>
    <p>Побед сегодня {{ wins }}/{{ economyConfig.tower.dailyWins }}</p>
    <p>Награда · {{ Math.floor(reward.essence) }} эссенции · {{ Math.floor(reward.credits) }} кредитов<span v-if="reward.crystals"> · {{ reward.crystals }} 💎</span></p>
    <p>Этаж {{ Math.ceil(floor/10)*10 }} · +300 💎 · билет призыва в Трюм</p>
    <p>Этаж {{ Math.ceil(floor/50)*50 }} · {{ Math.ceil(floor/50)*50>=300?'мифическая вещь':'легендарный ящик в Трюм' }}</p>
    <p v-if="notice" role="status">{{ notice }}</p>
    <button class="ship-button" :disabled="busy||wins>=economyConfig.tower.dailyWins" @click="fight">Бой</button>
  </section>
</template>
<style scoped>
.floor {font-size:2.5rem}
</style>
