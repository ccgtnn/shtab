<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { gymRepository, type GymSummary } from '@/api'
import { Button, Card } from '@/shared'
import { gymNumber } from './gymPresentation'
import { message } from './useGym'
const props = defineProps<{ revision: number }>()
const data = ref<GymSummary | null>(null), error = ref(''), loading = ref(false)
let generation = 0
async function load() {
  const token = ++generation
  loading.value = true; error.value = ''
  try { const result = await gymRepository.summary(); if (token === generation) data.value = result }
  catch (cause) { if (token === generation) error.value = message(cause) }
  finally { if (token === generation) loading.value = false }
}
watch(() => props.revision, load, { immediate: true })
onBeforeUnmount(() => generation++)
</script>
<template><Card class="gym-summary"><h2>За {{ data ? new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(data.from + 'T00:00:00Z')) : 'текущий месяц' }}</h2><p v-if="loading" role="status">Загружаю сводку…</p><p v-else-if="error" class="error" role="alert">{{ error }} <Button @click="load">Повторить</Button></p><div v-else-if="data" class="gym-stats"><div><strong>{{ gymNumber(data.workouts) }}</strong><span>тренировок</span></div><div><strong>{{ gymNumber(data.sets) }}</strong><span>подходов</span></div><div class="gym-record"><strong>{{ gymNumber(data.records) }}</strong><span>рекордов</span></div></div></Card></template>
