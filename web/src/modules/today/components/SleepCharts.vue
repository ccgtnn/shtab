<script setup lang="ts">
import { computed,onBeforeUnmount,ref,shallowRef,watch } from 'vue'
import { loadSleepHistory,type OverviewDay } from '@/api'
import { Sheet,LineChart,RangeSlider,useChartWindow,clock,sleepRevision,DEFAULT_SLEEP_TARGETS,type SliderRange } from '@/shared'
import { sleepDate,sleepDayX,sleepPlot,type SleepChartKind } from '../sleep-chart'
const props=defineProps<{open:boolean;kind:SleepChartKind;today:string;bedtime:string;wake?:string}>()
defineEmits<{close:[]}>()
const days=shallowRef<OverviewDay[]|null>(null),loading=ref(false),error=ref(''),selection=ref('')
let generation=0,disposed=false
const bounds=computed<SliderRange>(()=>[sleepDayX(days.value?.[0]?.date??props.today),sleepDayX(props.today)])
const range=useChartWindow(bounds)
const plot=computed(()=>sleepPlot(days.value??[],props.kind,props.kind==='bed'?props.bedtime:props.wake??DEFAULT_SLEEP_TARGETS.wake,range.value))
const hasData=computed(()=>days.value?.some(d=>d[props.kind==='bed'?'bedLocal':'wakeLocal']!=null))
const labels=computed(()=>(days.value??[]).map(d=>({x:sleepDayX(d.date),day:d.date,label:d.date})))
async function load(){
 const id=++generation;loading.value=true;error.value='';selection.value=''
 try{const result=await loadSleepHistory(props.today);if(!disposed&&id===generation){days.value=result;range.value=[...bounds.value]}}
 catch{if(!disposed&&id===generation)error.value='Не удалось загрузить сон.'}
 finally{if(!disposed&&id===generation)loading.value=false}
}
function select(date:string){
 const day=days.value?.find(d=>d.date===date),value=day?.[props.kind==='bed'?'bedLocal':'wakeLocal']
 selection.value=value?`${date.slice(8)}.${date.slice(5,7)}.${date.slice(0,4)} · ${value.slice(0,5)}`:''
}
watch(()=>props.open,open=>{if(open){range.value=[...bounds.value];selection.value='';if(days.value===null)void load()}},{immediate:true})
watch(sleepRevision,()=>{generation++;days.value=null;if(props.open)void load()})
onBeforeUnmount(()=>{disposed=true;generation++})
</script>
<template>
 <Sheet v-if="open" :open="open" :title="kind==='bed'?'График отбоя':'График подъёма'" @close="$emit('close')">
  <p v-if="loading" role="status">Загружаю сон…</p>
  <p v-else-if="error" role="alert">{{ error }} <button type="button" @click="load">Повторить</button></p>
  <p v-else-if="!hasData">Пока нет данных</p>
  <template v-else>
   <p class="muted">{{ plot.series[1]!.label }} · пунктир</p>
   <LineChart :title="kind==='bed'?'Время отбоя':'Время подъёма'" :series="plot.series" :labels="labels" :x-min="range[0]" :x-max="range[1]" :format-y="clock" @select="select" />
   <RangeSlider v-model="range" label="Период сна" :min="bounds[0]" :max="bounds[1]" :format-value="sleepDate" />
   <p>Среднее за период {{ plot.mean===null?'—':clock(plot.mean) }} · вовремя {{ plot.onTime }} из {{ plot.count }}</p>
   <p v-if="selection" role="status">{{ selection }}</p>
  </template>
 </Sheet>
</template>
