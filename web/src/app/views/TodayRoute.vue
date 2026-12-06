<script setup lang="ts">
import { reactive, ref } from 'vue'
import { TodayView } from '@/modules/today'
import { OperationSheet, useMoney } from '@/modules/money'
import { Button } from '@/shared'
defineProps<{ date?: string }>()
const money = reactive(useMoney(false)), expenseOpen = ref(false)
function openExpense() { expenseOpen.value = true; void money.refresh() }
</script>
<template>
  <TodayView :date="date">
    <template #quick-actions>
      <Button tone="blue" @click="openExpense">+ трата</Button>
      <OperationSheet v-if="expenseOpen" :open="true" :snapshot="money.snapshot" :busy="money.loading || money.saving" :error="money.error" :save="money.write" @close="expenseOpen = false" />
    </template>
  </TodayView>
  <p v-if="money.notice" class="muted" role="status">{{ money.notice }}</p>
</template>
