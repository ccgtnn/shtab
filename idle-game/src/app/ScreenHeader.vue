<script setup lang="ts">
import { ref,watch } from 'vue'
const props=defineProps<{title:string;subtitle?:string;disabled?:boolean;confirmExit?:boolean}>()
const emit=defineEmits<{back:[]}>()
const confirming=ref(false)
watch(()=>props.confirmExit,active=>{if(!active)confirming.value=false})
function back(){if(props.disabled)return;if(props.confirmExit)confirming.value=true;else emit('back')}
</script>
<template>
  <header class="screen-header">
    <button type="button" class="screen-back" aria-label="Назад" :disabled="disabled" @click="back">←</button>
    <div v-if="subtitle" class="screen-heading"><small>{{ subtitle }}</small><h2>{{ title }}</h2></div>
    <h2 v-else>{{ title }}</h2>
    <slot />
    <div v-if="confirming" class="screen-exit-confirm" role="alertdialog" aria-label="Подтвердить выход">
      <p>Выйти из текущего раунда? Незавершённый раунд не сохранится.</p>
      <button class="ship-button" :disabled="disabled" @click="confirming=false;$emit('back')">Выйти</button>
      <button class="ship-button" @click="confirming=false">Продолжить</button>
    </div>
  </header>
</template>
