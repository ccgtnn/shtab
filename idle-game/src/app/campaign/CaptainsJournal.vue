<script setup lang="ts">
import { ref } from 'vue'
import { chapterLocation,chapterStory,storyActs,storyUnlocked,type StoryScene } from '../../meta'
import ScreenHeader from '../ScreenHeader.vue'
import StoryOverlay from './StoryOverlay.vue'
import type { StorySession } from './story-session'

const props=defineProps<{chapter:number;session:StorySession}>()
defineEmits<{back:[]}>()
const selected=ref<StoryScene|null>(null)
const groups=storyActs.map((act,index)=>({act,chapters:Array.from({length:10},(_,i)=>{
  const chapter=index*10+i+1
  return {chapter,loc:chapterLocation(chapter),scenes:chapterStory(chapter)}
})}))
const label={prologue:'Пролог',arrival:'Прибытие',boss:'Речь босса',victory:'Победа',epilogue:'Эпилог'}
const open=(scene:StoryScene)=>storyUnlocked(scene,props.chapter,props.session.has(scene))
</script>

<template>
  <section class="captains-journal">
    <ScreenHeader title="Журнал капитана" @back="$emit('back')" />
    <section v-for="(group,index) in groups" :key="group.act.name">
      <h3>{{ chapter>=index*10+1?group.act.name:'Акт II · ???' }}</h3>
      <section v-for="item in group.chapters" :key="item.chapter" class="journal-chapter">
        <h4>Глава {{ item.chapter }} · {{ item.chapter<=chapter?item.loc.name:'???' }}</h4>
        <div class="journal-links">
          <button v-for="entry in item.scenes" :key="entry.key" class="ship-button" type="button"
            :disabled="!open(entry)" @click="selected=entry">{{ open(entry)?label[entry.kind]:'???' }}</button>
        </div>
      </section>
    </section>
    <button v-if="chapter>=21" class="ship-button" type="button" @click="selected=chapterStory(21)[0]!">Эхо Разлома · Прибытие</button>
    <StoryOverlay v-if="selected" :key="selected.key" :scene="selected" review @done="selected=null" />
  </section>
</template>

<style scoped>
.journal-chapter {margin-block:8px;padding:8px;border-radius:var(--ship-radius);background:var(--ship-card)}
.journal-chapter h4 {margin:0 0 6px}
.journal-links {display:flex;flex-wrap:wrap;gap:6px}
.journal-links button {background:var(--ship-bg)}
</style>
