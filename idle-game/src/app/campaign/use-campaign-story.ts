import { ref,shallowRef,watch,type Ref } from 'vue'
import { chapterStory,type StoryScene } from '../../meta'
import { createStorySession,type StorySession } from './story-session'
import type { GameStore,ScreenPage } from '../use-screen-navigation'
export function useCampaignStory(game:GameStore,page:Ref<ScreenPage>,battleBack:Ref<'campaign'|'rift'>){
  const story=shallowRef<StorySession>()
  const storyEnding=ref<StoryScene[]>([])
  const previewBoss=ref<StoryScene|null>(null)
  let storyOwner:string|null=null
  watch([()=>game.storyOwner,()=>game.view.state?.campaign.chapter],([owner,chapter])=>{
    if(!owner||!chapter){
      story.value=undefined
      storyOwner=null
      storyEnding.value=[]
      previewBoss.value=null
    }else if(owner!==storyOwner){
      storyOwner=owner
      storyEnding.value=[]
      previewBoss.value=null
      story.value=createStorySession(owner,game.sandbox,chapter)
    }
  },{immediate:true})
  function showBossPreview(chapter:number){
    if(game.sandbox&&game.view.state&&Number.isInteger(chapter)&&chapter>=1&&chapter<=20)
      previewBoss.value=chapterStory(chapter).find(scene=>scene.kind==='boss')??null
  }
  function closeBattle(results:boolean){
    const receipt=game.view.state?.lastBattle
    const session=story.value
    if(results&&session&&battleBack.value==='campaign'&&receipt?.firstClear&&receipt.stage===20){
      storyEnding.value=chapterStory(receipt.chapter).filter(scene=>
        (scene.kind==='victory'||scene.kind==='epilogue')&&!session.has(scene))
    }
    page.value=battleBack.value
  }
  function finishStoryEnding(){
    const scene=storyEnding.value[0]
    if(scene)story.value?.mark(scene)
    storyEnding.value=storyEnding.value.slice(1)
  }
  return {story,storyEnding,previewBoss,showBossPreview,closeBattle,finishStoryEnding}
}
