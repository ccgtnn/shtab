<script setup lang="ts">
defineProps<{title:string;subtitle?:string}>()
defineEmits<{back:[]}>()
</script>
<template>
 <header class="screen-header">
  <button type="button" class="screen-back" aria-label="Назад" @click="$emit('back')">←</button>
  <div v-if="subtitle" class="screen-heading"><small>{{ subtitle }}</small><h2>{{ title }}</h2></div>
  <h2 v-else>{{ title }}</h2>
 </header>
</template>
