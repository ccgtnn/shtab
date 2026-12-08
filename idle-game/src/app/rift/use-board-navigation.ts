import { computed,ref,shallowRef,watch,type Ref } from 'vue'
import { bonusBoardAvailable,prepareTowerBattle,trainingZones,type TrainingZone } from '../../meta'
import type { GameDay } from '../../core'
import type { GameStore,ScreenPage } from '../use-screen-navigation'
export function useBoardNavigation(game:GameStore,day:Ref<GameDay>,page:Ref<ScreenPage>){
  const boardBattle=shallowRef<{floor:number;day:typeof day.value;prepared:NonNullable<ReturnType<typeof prepareTowerBattle>>}|null>(null)
  const bonusBoard=shallowRef<{zone:TrainingZone;day:typeof day.value;chapter:number;seed:number}|null>(null)
  const bonusBack=ref<ScreenPage>('home')
  const boardRun=ref(0)
  const focusedBoard=computed(()=>page.value==='rift-board'||page.value==='bonus-board')
  function openBoardBattle(){
    const state=game.view.state
    if(!state)return false
    const floor=state.towerFloor+1
    const prepared=prepareTowerBattle(state,floor,day.value)
    if(!prepared)return false
    boardBattle.value={floor,day:day.value,prepared}
    boardRun.value++
    page.value='rift-board'
    return true
  }
  function closeBoardBattle(){
    page.value='rift'
    boardBattle.value=null
  }
  function openBonus(zone?:TrainingZone){
    const state=game.view.state
    if(!state||game.view.blocked)return
    const selected=zone??trainingZones.find(item=>bonusBoardAvailable(state,day.value,item,game.sandbox))
    if(!selected||!bonusBoardAvailable(state,day.value,selected,game.sandbox))return
    bonusBack.value=page.value
    bonusBoard.value={zone:selected,day:day.value,chapter:state.maxReachedChapter,seed:state.sessionSeed}
    page.value='bonus-board'
  }
  function closeBonus(){
    page.value=bonusBack.value
    bonusBoard.value=null
  }
  watch(()=>game.auth, auth=>{if(auth!=='signed-in'){page.value='home';boardBattle.value=null;bonusBoard.value=null}})
  watch(()=>game.view.state,state=>{if(!state&&focusedBoard.value){page.value='home';boardBattle.value=null;bonusBoard.value=null}},{flush:'sync'})
  return {boardBattle,bonusBoard,boardRun,focusedBoard,openBoardBattle,closeBoardBattle,openBonus,closeBonus}
}
