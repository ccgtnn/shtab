<script setup lang="ts">
import { Card } from '@/shared'
import type { OverviewDay } from '@/api'
import type { OverviewChartsModel } from './chartModels'
import SleepRibbon from './SleepRibbon.vue'
const props = defineProps<{ today: string; model: OverviewChartsModel }>()
const emit = defineEmits<{ select: [day: OverviewDay] }>()
const vm = props.model
</script>
<template>
    <Card><h2>Сон</h2><p v-if="!today || vm.loading" class="muted chart-state">Загружаю сон…</p><p v-else-if="vm.error" class="muted chart-state">Не удалось загрузить выбранный период.</p><SleepRibbon v-else :days="vm.visibleSleep" :records="vm.sleepRecords" :errors="vm.sleepErrors" :averages="vm.averages" :averages-loading="vm.averagesLoading" :more="vm.visibleSleep.length < vm.sleepDays.length" @select="emit('select', $event)" @more="vm.sleepCount += 14" @retry="vm.loadSleep" /></Card>
</template>
