import { ref } from 'vue'
import type { StoryScene } from '../../meta'

interface StoredStory { before:number; seen:string[] }

export function createStorySession(owner:string,sandbox:boolean,chapter:number,storage?:Pick<Storage,'getItem'|'setItem'>){
  const key='cs_campaign_story:'+encodeURIComponent(owner)+(sandbox?':sandbox':'')
  function store(value:StoredStory){
    try{(storage??globalThis.localStorage).setItem(key,JSON.stringify(value))}catch{ /* Reading scenes still works for this session. */ }
  }
  function load(){
    try{
      const raw=(storage??globalThis.localStorage).getItem(key)
      if(raw){
        const value=JSON.parse(raw) as Partial<StoredStory>|null
        if(value&&Number.isSafeInteger(value.before)&&value.before!>=1&&Array.isArray(value.seen))
          return {before:value.before!,seen:value.seen.filter(id=>typeof id==='string')}
      }
    }catch{ /* Treat unavailable or corrupt storage as a first visit. */ }
    const initial={before:chapter,seen:[]}
    store(initial)
    return initial
  }
  const current=ref(load())
  const has=(scene:StoryScene)=>scene.chapter<current.value.before||current.value.seen.includes(scene.key)
  function mark(scene:StoryScene){
    if(has(scene))return
    current.value={...current.value,seen:[...current.value.seen,scene.key]}
    store(current.value)
  }
  return {has,mark}
}
export type StorySession=ReturnType<typeof createStorySession>
