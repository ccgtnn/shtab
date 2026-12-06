<script setup lang="ts">
import { reactive, ref } from 'vue'
import { Button, parseKopecks } from '@/shared'
import type { MoneyAccountKind } from '@/api'
import { accountKinds } from './presentation'
const props = defineProps<{ busy: boolean; save: (body: { id: string; name: string; kind: MoneyAccountKind; opening_balance: string }) => Promise<boolean> }>()
const form = reactive({ name: '', kind: 'card' as MoneyAccountKind, amount: '' })
const error = ref('')
async function submit() {
  if (props.busy) return
  error.value = ''
  try {
    const name = form.name.trim()
    if (!name || name.length > 100) throw new Error('Введите название (до 100 символов).')
    const opening_balance = parseKopecks(form.amount)
    if (await props.save({ id: crypto.randomUUID(), name, kind: form.kind, opening_balance })) {
      form.name = ''; form.amount = ''
    }
  } catch (cause) { error.value = cause instanceof Error ? cause.message : 'Проверьте значения.' }
}
</script>
<template>
  <form class="stack money-account-form" @submit.prevent="submit">
    <label class="field">Название<input v-model="form.name" class="input" required maxlength="100" :disabled="busy" /></label>
    <label class="field">Тип счёта<select v-model="form.kind" class="input" :disabled="busy"><option v-for="(label, kind) in accountKinds" :key="kind" :value="kind">{{ label }}</option></select></label>
    <label class="field">Начальный остаток, ₽<input v-model="form.amount" class="input" inputmode="decimal" required :disabled="busy" /></label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <Button type="submit" tone="blue" :disabled="busy">Добавить счёт</Button>
  </form>
</template>
