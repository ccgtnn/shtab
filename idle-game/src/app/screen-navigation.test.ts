import { createPinia } from 'pinia'
import { effectScope,nextTick,ref } from 'vue'
import { expect,it } from 'vitest'
import { useGameStore } from './store'
import { useScreenNavigation } from './use-screen-navigation'
import { chapterStory } from '../meta'
import { towerTestState } from '../../tools/tower-test-fixture'

function setup(){
 const game=useGameStore(createPinia())
 game.auth='signed-in';game.storyOwner='navigation-test-owner'
 game.view={...game.view,state:towerTestState()}
 const scope=effectScope(),day=ref('2026-12-07')
 const navigation=scope.run(()=>useScreenNavigation(game,day))!
 return {game,day,navigation,stop:()=>scope.stop()}
}
it('keeps the tower run snapshot while the clock advances, and clears boards on state loss',()=>{
 const {game,day,navigation:n,stop}=setup()
 try{
  expect(n.openBoardBattle()).toBe(true)
  const snapshot=n.boardBattle.value
  expect(snapshot?.day).toBe('2026-12-07')
  expect(n.page.value).toBe('rift-board')
  expect(n.currenciesVisible.value).toBe(false)
  day.value='2026-12-08'
  expect(n.boardBattle.value).toBe(snapshot)
  n.closeBoardBattle()
  expect(n.page.value).toBe('rift')
  expect(n.boardBattle.value).toBeNull()
  expect(n.openBoardBattle()).toBe(true)
  expect(n.boardRun.value).toBe(2)
  expect(n.boardBattle.value?.day).toBe(day.value)
  game.view={...game.view,state:null}
  expect(n.page.value).toBe('home')
  expect(n.boardBattle.value).toBeNull()
 }finally{stop()}
})
it('returns a bonus game to its originating screen and clears it on sign-out',async()=>{
 const {game,day,navigation:n,stop}=setup()
 try{
  n.page.value='training'
  n.openBonus('morning')
  expect(n.page.value).toBe('training')
  game.view.state!.localClaims['training-morning:'+day.value]=1
  n.openBonus('morning')
  expect(n.page.value).toBe('bonus-board')
  expect(n.bonusBoard.value).toMatchObject({zone:'morning',day:day.value})
  n.closeBonus()
  expect(n.page.value).toBe('training')
  expect(n.bonusBoard.value).toBeNull()
  n.openBonus('morning');game.auth='signed-out'
  await nextTick()
  expect(n.page.value).toBe('home')
  expect(n.bonusBoard.value).toBeNull()
 }finally{stop()}
})
it('does not reuse another owner’s story session or ending',async()=>{
 const {game,navigation:n,stop}=setup()
 try{
  const scene=chapterStory(1).find(s=>s.kind==='victory')!
  n.story.value!.mark(scene)
  n.storyEnding.value=[scene]
  game.storyOwner='navigation-other-owner'
  await nextTick()
  expect(n.storyEnding.value).toEqual([])
  expect(n.story.value!.has(scene)).toBe(false)
  game.storyOwner=null
  await nextTick()
  expect(n.story.value).toBeUndefined()
  expect(n.previewBoss.value).toBeNull()
 }finally{stop();localStorage.removeItem('cs_campaign_story:navigation-test-owner');localStorage.removeItem('cs_campaign_story:navigation-other-owner')}
})
it('opens faction chests from home and resets the tab for ordinary summon navigation',()=>{
 const {navigation:n,stop}=setup()
 try{
  n.openFactionChests();expect(n.page.value).toBe('summon');expect(n.summonTab.value).toBe('chests');expect(n.summonBack.value).toBe('home')
  n.page.value='home';n.openHomeNav('summon');expect(n.summonTab.value).toBe('summon')
 }finally{stop()}
})
