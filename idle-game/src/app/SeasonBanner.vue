<script setup lang="ts">
import { computed } from 'vue'
import { activeSeason } from '../meta'
import type { GameDay } from '../core'
import { seasonInfo } from './season-info'
import { artUrl } from './ship/layout'
const props=defineProps<{day:GameDay}>()
defineEmits<{calendar:[]}>()
const season=computed(()=>activeSeason(props.day))
const info=computed(()=>seasonInfo[season.value.id])
</script>
<template>
 <section v-if="season.id!=='none'" class="season-banner" :style="{'--season-accent':info.color}">
  <img :src="artUrl(info.icon)" alt="" :width="season.id==='new-year'?96:48" :height="season.id==='new-year'?96:48">
  <div><h2>{{ info.title }}</h2><p><span v-for="line in info.bonus.split(' · ')" :key="line">{{ line }}</span></p>
   <button v-if="season.id==='new-year'" class="ship-button" @click="$emit('calendar')">Календарь</button>
  </div>
 </section>
</template>
<style scoped>
.season-banner {display:flex;gap:10px;align-items:center;padding:9px 10px;border:1px solid var(--season-accent);border-radius:12px;background:#101b2c}
.season-banner img {object-fit:contain;flex:none}
.season-banner h2 {font-size:1.05rem;margin:0;color:var(--season-accent)}
.season-banner p {font-size:.85rem;margin:3px 0;line-height:1.4}
.season-banner p span {display:block}
.season-banner>div {min-width:0}
</style>
