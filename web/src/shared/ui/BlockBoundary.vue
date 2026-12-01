<script setup lang="ts">
import { defineComponent, onErrorCaptured, ref } from 'vue'
import Card from './Card.vue'
import Button from './Button.vue'
defineProps<{ label: string }>()
const failed = ref(false), generation = ref(0)
// Execute the slot in a child render, so errors in slot expressions are also descendants.
const Content = defineComponent({ setup: (_, { slots }) => () => slots.default?.() })
onErrorCaptured(() => { failed.value = true; return false })
function retry() { generation.value++; failed.value = false }
</script>
<template>
  <Card v-if="failed" class="block-error" role="alert" :aria-label="label">
    <h2>{{ label }}</h2>
    <p>Не удалось показать блок</p>
    <Button @click="retry">Повторить</Button>
  </Card>
  <Content v-else :key="generation"><slot /></Content>
</template>
