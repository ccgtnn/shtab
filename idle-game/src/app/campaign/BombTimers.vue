<script setup lang="ts">
import { computed } from 'vue'
const props=defineProps<{statuses?:Record<string,number>;expires?:Record<string,number>;nowMs:number}>()
const bombs=computed(()=>Object.keys(props.statuses??{}).filter(key=>key.startsWith('bomb:')).map(key=>({key,seconds:Math.max(0,Math.ceil(((props.expires?.[key]??props.nowMs)-props.nowMs)/1000))})))
</script>
<template><div v-if="bombs.length" class="bomb-timers" aria-label="Бомба"><span v-for="bomb in bombs" :key="bomb.key">Бомба {{ bomb.seconds }}с</span></div></template>
<style scoped>
.bomb-timers {position:absolute;z-index:2;bottom:0;left:50%;transform:translateX(-50%);width:max-content;max-width:100%;display:grid;justify-items:center;pointer-events:none;color:#fff0bb;font-size:8px;line-height:1.2;text-align:center;text-shadow:0 1px 2px #000}
.bomb-timers span {background:#201607df;border-radius:3px;padding:1px 2px;white-space:nowrap}
</style>
