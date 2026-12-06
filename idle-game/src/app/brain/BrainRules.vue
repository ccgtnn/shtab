<script setup lang="ts">
defineProps<{title:string;rank:number;rankName:string;rule:string}>()
defineEmits<{start:[];back:[]}>()
</script>
<template>
  <section class="ship-placeholder brain-rules">
    <h2>{{ title }}</h2>
    <p>Ранг {{ rank }} · {{ rankName }}</p>
    <p>{{ rule }}</p>
    <div class="brain-example"><slot /></div>
    <div class="ship-actions">
      <button class="ship-button" @click="$emit('start')">Начать</button>
      <button class="ship-button" @click="$emit('back')">Назад</button>
    </div>
  </section>
</template>
