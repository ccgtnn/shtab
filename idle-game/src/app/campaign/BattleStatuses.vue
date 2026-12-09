<script setup lang="ts">
import { computed } from 'vue'
const props=defineProps<{statuses?:Record<string,number>;expires?:Record<string,number>;nowMs?:number}>()
const visible=computed(()=>Object.entries(props.statuses??{}).filter(([key])=>!key.startsWith('bomb:')&&(key!=='rewind'||(props.expires?.[key]??Infinity)>(props.nowMs??0))))
const labels:Record<string,string>={'lullaby-sleep':'Сон','song-energy':'Энергия −20%','architect-shield':'Щит Зодчей','nameless-attack':'Атака',phoenix:'Феникс',exile:'За дверью',heat:'♨ Жар',poison:'☠',stun:'✦',blind:'◉','focus-mark':'Метка',debt:'Долг','healing-curse':'Проклятие','healing-reversal':'Лечение = урон',scavenger:'Падальщица',illusion:'Иллюзия',evasion:'Уклонение','evasion-ult':'Уклонение',rewind:'Отмотка','bomb-stun':'✦'}
</script>
<template>
 <div class="battle-statuses"><span v-for="[key,stacks] in visible" :key="key" :title="String(key)">{{ labels[key]??'◆' }}<sup v-if="stacks>1||key==='heat'||key==='scavenger'">{{ stacks }}</sup></span></div>
</template>

<style scoped>
.battle-statuses {display:flex;flex-wrap:wrap;justify-content:center;gap:2px;max-width:100%;overflow-wrap:anywhere}
.battle-statuses span {min-width:0;max-width:100%}
</style>
