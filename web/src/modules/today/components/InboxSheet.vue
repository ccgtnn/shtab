<script setup lang="ts">
import { Button, Sheet } from '@/shared'
import type { Task } from '@/api'
defineProps<{ open: boolean; items: Task[]; submitting: boolean; error: string; pending: boolean }>()
defineEmits<{ close: []; select: [id: string]; remove: [id: string] }>()
</script>
<template>
  <Sheet :open="open" title="Из кучи" @close="$emit('close')">
    <div class="stack">
      <p v-if="!items.length" class="muted">В куче пока пусто.</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <p v-if="pending" class="muted">Изменения сохранены на устройстве, ожидают отправки.</p>
      <div v-for="item in items" :key="item.id" class="inbox-choice">
        <span>{{ item.title }}<small v-if="item.planMin != null" class="muted"> · {{ item.planMin }} мин</small></span>
        <div class="inbox-actions">
          <Button tone="blue" :disabled="submitting" @click="$emit('select', item.id)">На сегодня</Button>
          <Button tone="red" :disabled="submitting" @click="$emit('remove', item.id)">Удалить</Button>
        </div>
      </div>
    </div>
  </Sheet>
</template>
