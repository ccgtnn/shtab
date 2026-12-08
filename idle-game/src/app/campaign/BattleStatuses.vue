<script setup lang="ts">
defineProps<{statuses?:Record<string,number>}>()
const labels:Record<string,string>={phoenix:'Феникс',exile:'За дверью',heat:'♨ Жар',poison:'☠',stun:'✦',blind:'◉','focus-mark':'Метка',debt:'Долг','healing-curse':'Проклятие','healing-reversal':'Лечение = урон',scavenger:'Падальщица'}
</script>
<template>
 <div class="battle-statuses"><span v-for="(stacks,key) in statuses" :key="key" :title="String(key)">{{ labels[key]??'◆' }}<sup v-if="stacks>1||key==='heat'||key==='scavenger'">{{ stacks }}</sup></span></div>
</template>

<style scoped>
.battle-statuses {display:flex;flex-wrap:wrap;justify-content:center;gap:2px;max-width:100%;overflow-wrap:anywhere}
.battle-statuses span {min-width:0;max-width:100%}
</style>
