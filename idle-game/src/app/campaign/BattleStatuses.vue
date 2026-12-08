<script setup lang="ts">
defineProps<{statuses?:Record<string,number>}>()
const labels:Record<string,string>={phoenix:'Феникс',exile:'За дверью',heat:'♨ Жар',poison:'☠',stun:'✦',blind:'◉'}
</script>
<template>
 <div class="battle-statuses"><span v-for="(stacks,key) in statuses" :key="key" :title="String(key)">{{ labels[key]??'◆' }}<sup v-if="stacks>1||key==='heat'">{{ stacks }}</sup></span></div>
</template>
