<script setup lang="ts">
import { computed } from 'vue'
import { activeSeason,factionChestWindow,factionNames } from '../meta'
import type { GameDay } from '../core'
import { seasonInfo } from './season-info'
import { artUrl } from './ship/layout'
const props=defineProps<{day:GameDay;treeVisible?:boolean}>()
defineEmits<{calendar:[];chests:[];tree:[]}>()
const chest=computed(()=>factionChestWindow(props.day))
const season=computed(()=>activeSeason(props.day))
const info=computed(()=>seasonInfo[season.value.id])
</script>
<template>
 <div class="season-banner-wrap" :class="{'has-chest':chest}"><section v-if="season.id!=='none'" class="season-banner" :style="{'--season-accent':info.color}">
  <button v-if="chest&&season.id==='new-year'" class="compact-calendar" aria-label="Календарь" @click="$emit('calendar')"><img :src="artUrl(info.icon)" alt="" width="40" height="40"></button>
  <img v-else :src="artUrl(info.icon)" alt="" :width="season.id==='new-year'?96:48" :height="season.id==='new-year'?96:48">
  <div><h2>{{ info.title }}</h2><p><span v-for="line in info.bonus.split(' · ')" :key="line">{{ line }}</span></p>
   <button v-if="season.id==='new-year'&&!chest" class="ship-button" @click="$emit('calendar')">Календарь</button>
  </div>
  <button v-if="treeVisible" class="tree-entry ship-button" aria-label="Ёлка корабля" @click="$emit('tree')">🎄</button>
 </section><button v-if="chest" class="faction-event-line" @click="$emit('chests')">Сундуки: {{ factionNames[chest.event.faction] }} · {{ chest.active?'ещё':'через' }} {{ chest.days }} дн.</button></div>
</template>
<style scoped>
.tree-entry{flex:none;min-width:44px;min-height:44px;font-size:24px;margin-left:auto}
.has-chest .season-banner{padding:6px;gap:8px}.has-chest .season-banner>img{width:44px;height:44px}.has-chest .season-banner h2{font-size:14px}.has-chest .season-banner p{font-size:11px;line-height:1.2;margin:2px 0}.compact-calendar{flex:none;width:44px;height:44px;padding:0;border:0;background:transparent;cursor:pointer}.compact-calendar img{width:40px;height:40px}
.season-banner-wrap{display:grid;gap:4px}.faction-event-line{min-height:44px;padding:6px 10px;border:1px solid #eac66a;border-radius:10px;background:#101b2c;color:#f1d18a;font:inherit;font-size:13px;text-align:left}
.season-banner {display:flex;gap:10px;align-items:center;padding:9px 10px;border:1px solid var(--season-accent);border-radius:12px;background:#101b2c}
.season-banner img {object-fit:contain;flex:none}
.season-banner h2 {font-size:1.05rem;margin:0;color:var(--season-accent)}
.season-banner p {font-size:.85rem;margin:3px 0;line-height:1.4}
.season-banner p span {display:block}
.season-banner>div {min-width:0}
</style>
