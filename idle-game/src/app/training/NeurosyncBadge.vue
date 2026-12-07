<script setup lang="ts">
import { formatDecimal } from '../format-number'
import { computed } from 'vue'
import { artUrl } from '../ship/layout'
import './neurosync.css'
const props=defineProps<{bonus:number;link?:boolean}>()
defineEmits<{open:[]}>()
const label=computed(()=>props.bonus>0?'Нейросинхрон +'+formatDecimal((props.bonus*100))+'%':'Нейросинхрон 0% — пройди тренировку')
</script>
<template>
  <component :is="link?'button':'span'" :type="link?'button':undefined" class="neurosync-badge" :class="{inactive:bonus===0}" @click="link&&$emit('open')">
    <img :src="artUrl('training-complete')" width="24" height="24" alt="">{{ label }}
  </component>
</template>
