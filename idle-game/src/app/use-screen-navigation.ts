import { computed,ref,type Ref } from 'vue'
import type { GameDay } from '../core'
import type { useGameStore } from './store'
import { towerUnlocked } from '../meta'
import { artUrl } from './ship/layout'
import { gameIcons } from './brain/game-icons'
import { useBoardNavigation } from './rift/use-board-navigation'
import { useCampaignStory } from './campaign/use-campaign-story'
export type GameStore=ReturnType<typeof useGameStore>
export type ScreenPage='beyond'|'reward-history'|'home'|'brain'|'stroop'|'memory'|'hiddenrule'|'navigator'|'nback'|'tower'|'training'|'profile'|'crew'|'summon'|'campaign'|'battle'|'training-hub'|'rift'|'rift-board'|'bonus-board'|'cargo'|'tree'|'season-calendar'|'cabins'|'safe'
export function useScreenNavigation(game:GameStore,day:Ref<GameDay>){
  const summonTab=ref<'summon'|'chests'>('summon')
  function openFactionChests(){summonTab.value='chests';summonBack.value='home';page.value='summon'}
  const summonBack=ref<'home'|'crew'|'campaign'>('home')
  const trainingBack=ref<'home'|'training-hub'>('home')
  const page=ref<ScreenPage>('home')
  const battleBack=ref<'campaign'|'rift'>('campaign')
  const boards=useBoardNavigation(game,day,page)
  const {focusedBoard}=boards
  const currenciesVisible=computed(()=>game.auth==='signed-in'&&game.view.state&&!focusedBoard.value&&page.value!=='campaign'&&!(page.value==='battle'&&battleBack.value==='rift'))
  const story=useCampaignStory(game,page,battleBack)
  const homeNav=[
    {page:'campaign',label:'Кампания',icon:artUrl('nav-campaign')},
    {page:'crew',label:'Экипаж',icon:artUrl('nav-crew')},
    {page:'summon',label:'Призыв',icon:artUrl('nav-summon')},
    {page:'brain',label:'Тренажёры',icon:gameIcons.memory},
    {page:'rift',label:'Башня',icon:artUrl('nav-tower')},
  ] as const
  function openHomeNav(target:(typeof homeNav)[number]['page']){
    if(target==='rift'&&game.view.state&&!towerUnlocked(game.view.state))return
    if(!game.view.state||(target==='brain'&&game.view.blocked))return
    if(target==='summon'){summonBack.value='home';summonTab.value='summon'}
    page.value=target
  }
  return {page,summonTab,openFactionChests,summonBack,trainingBack,battleBack,currenciesVisible,homeNav,openHomeNav,...boards,...story}
}
export type ScreenNavigation=ReturnType<typeof useScreenNavigation>
