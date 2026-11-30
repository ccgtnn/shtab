<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
const props = defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
let previousFocus: HTMLElement | null = null
watch(() => props.open, async (open) => {
  await nextTick()
  if (open) { previousFocus = document.activeElement as HTMLElement; dialog.value?.showModal() }
  else { dialog.value?.close(); previousFocus?.focus() }
}, { immediate: true })
onBeforeUnmount(() => { if (props.open) previousFocus?.focus() })
</script>
<template><dialog ref="dialog" class="sheet" :aria-label="title" @cancel.prevent="emit('close')" @click="($event.target === dialog) && emit('close')"><div class="stack"><div class="row"><h2>{{ title }}</h2><button class="close" aria-label="Закрыть" @click="emit('close')">×</button></div><slot /></div></dialog></template>
<style scoped>.sheet { color: var(--text); background: var(--card); border: 1px solid var(--border); border-radius: var(--radius-lg) var(--radius-lg) 0 0; padding: var(--space-6); width: min(100%, 36rem); overflow-y: auto; overscroll-behavior: contain; max-height: 85dvh; margin: auto auto 0; box-shadow: var(--shadow); }.sheet::backdrop { background: #0009; }.close { margin-left: auto; color: var(--text); background: transparent; border: 0; min-width: 44px; min-height: 44px; font-size: var(--text-title); }</style>
