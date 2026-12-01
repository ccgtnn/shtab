<script setup lang="ts">
import { Sheet } from '@/shared'
import type { Task } from '@/api'
defineProps<{ open: boolean; items: Task[] }>()
defineEmits<{ close: []; select: [id: string] }>()
</script>
<template>
  <Sheet :open="open" title="Из кучи" @close="$emit('close')">
    <div class="stack">
      <p v-if="!items.length" class="muted">В куче пока пусто.</p>
      <button v-for="item in items" :key="item.id" type="button" class="inbox-choice" @click="$emit('select', item.id)">{{ item.title }} <span>＋</span></button>
    </div>
  </Sheet>
</template>
