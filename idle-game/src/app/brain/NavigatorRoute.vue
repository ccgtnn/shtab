<script setup lang="ts">
import { computed } from 'vue'
import { lazyScreen } from '../lazy-screen'
import { practiceSeed,navigatorEngine,loadNavigatorView,type PracticeRound,type NavigatorRound,type NavigatorStats } from '../../meta'
import type { BrainResult } from '../../engines'
import { useTrainerSession } from './useTrainerSession'
const props=defineProps<{submitRound?:(round:PracticeRound)=>Promise<boolean>}>()
const emit=defineEmits<{back:[];complete:[round:PracticeRound]}>()
const NavigatorView=lazyScreen(loadNavigatorView)
const session=useTrainerSession('navigator',()=>props.submitRound,round=>emit('complete',round),['playing'],()=>{})
const {progress,before,after,phase,saving,saveError}=session
const interrupted=computed(()=>phase.value==='interrupted')
function start(){
 const state=session.begin();if(!state)return null
 const round=navigatorEngine.generate(practiceSeed(state),before.value.rank,before.value.difficulty)
 session.captureDay();session.startClock();phase.value='playing'
 if(session.interruptIfHidden())return null
 return round
}
async function complete(round:NavigatorRound,result:BrainResult<NavigatorStats>,durationMs:number){await session.finish(session.generation,round,result,durationMs)}
</script>
<template>
 <NavigatorView :start="start" :rank="progress.rank" :difficulty="progress.difficulty" :after-rank="after.rank" :after-difficulty="after.difficulty" :busy="saving" :save-error="saveError" :interrupted="interrupted" @back="$emit('back')" @complete="complete"><template #header-extra><slot name="header-extra" /></template></NavigatorView>
</template>
