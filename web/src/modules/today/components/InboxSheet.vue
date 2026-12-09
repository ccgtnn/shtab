<script setup lang="ts">
import { Sheet } from '@/shared'
import type { Task } from '@/api'
defineProps<{ open: boolean; items: Task[]; undoable: Task[]; submitting: boolean; error: string; pending: boolean }>()
defineEmits<{ close: []; select: [id: string]; remove: [id: string]; undo: [id: string] }>()
</script>
<template>
  <Sheet :open="open" :title="`Куча · ${items.length}`" @close="$emit('close')">
    <div class="inbox-list">
      <p v-if="!items.length" class="muted">В куче пока пусто.</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="pending" class="muted">Изменения сохранены на устройстве, ожидают отправки.</p>
      <div v-for="item in items" :key="item.id" class="inbox-choice">
        <span class="inbox-task-label"><span class="inbox-title" :title="item.title">{{ item.title }}</span><small :aria-label="'Вес дела: '+item.weight">{{ '●'.repeat(item.weight)+'○'.repeat(3-item.weight) }}</small></span>
        <small v-if="item.planMin != null" class="inbox-plan muted">· {{ item.planMin }} мин</small>
        <button type="button" class="inbox-icon" :disabled="submitting" :aria-label="`На сегодня: ${item.title}`" @click="$emit('select', item.id)">↗</button>
        <button type="button" class="inbox-icon inbox-delete" :disabled="submitting" :aria-label="`Удалить: ${item.title}`" @click="$emit('remove', item.id)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" />
          </svg>
        </button>
      </div>
      <div v-for="item in undoable" :key="item.id" class="inbox-undo" role="status">
        <span :title="item.title">Удалено ·</span>
        <button type="button" :aria-label="`Отменить удаление: ${item.title}`" @click="$emit('undo', item.id)">Отменить</button>
      </div>
    </div>
  </Sheet>
</template>

<style scoped>
.inbox-task-label{display:flex;align-items:center;gap:6px;min-width:0}.inbox-task-label .inbox-title{min-width:0;flex:1}.inbox-task-label small{flex:none;white-space:nowrap}
</style>
