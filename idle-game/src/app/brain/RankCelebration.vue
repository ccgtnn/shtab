<script setup lang="ts">
import { rankLabel } from '../training/labels'
import { rankIcon } from './rank-icons'
defineProps<{rank:number;modeName:string}>()
</script>
<template>
  <div class="rank-celebration" role="status">
    <img :src="rankIcon(rank)" width="120" height="120" alt="">
    <p>Поздравляем! Новый ранг: {{ rankLabel(rank) }} · {{ modeName }}</p>
  </div>
</template>
