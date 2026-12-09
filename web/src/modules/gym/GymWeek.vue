<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { gymRepository } from '@/api'
import { shiftIsoDate } from '@/shared'
const props = defineProps<{ date: string; today: string; disabled: boolean; revision: number }>()
defineEmits<{ select: [date: string] }>()
const marked = ref<string[]>([])
const monday = computed(() => props.date ? shiftIsoDate(props.date, -(new Date(props.date + 'T00:00:00Z').getUTCDay() + 6) % 7) : '')
const days = computed(() => monday.value ? ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map((label, i) => ({ label, date: shiftIsoDate(monday.value, i) })) : [])
let generation = 0
watch([monday, () => props.revision], async () => {
  const token = ++generation
  marked.value = []
  if (!days.value.length) return
  const months = [...new Set(days.value.map(day => day.date.slice(0, 7)))].map(month => days.value.filter(day => day.date.startsWith(month)))
  try {
    const result = await Promise.all(months.map(group => gymRepository.days(group[0]!.date, group.at(-1)!.date)))
    if (token === generation) marked.value = result.flat().filter(day => day.sets > 0).map(day => day.date)
  } catch { /* Week markers are optional. The workout remains available. */ }
}, { immediate: true })
onBeforeUnmount(() => generation++)
</script>
<template>
  <nav class="gym-week" aria-label="Дни недели"><button v-for="day in days" :key="day.date" type="button" :class="{recorded: marked.includes(day.date)}" :aria-label="`${day.label}, ${day.date}${marked.includes(day.date) ? ', есть запись' : ''}`" :aria-pressed="day.date === date" :disabled="disabled || day.date > today" @click="$emit('select', day.date)"><span>{{ day.label }}</span><strong>{{ Number(day.date.slice(8)) }}</strong><i aria-hidden="true" /></button></nav>
</template>
<style scoped>
.gym-week button {position:relative;padding-bottom:14px;}
.recorded strong {color:var(--green);}
.recorded i {position:absolute;bottom:5px;left:calc(50% - 2px);width:4px;height:4px;border-radius:50%;background:var(--green);}
[aria-pressed=true].recorded strong {color:var(--bg);}
[aria-pressed=true].recorded i {background:var(--bg);}
</style>
