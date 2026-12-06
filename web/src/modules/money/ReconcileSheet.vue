<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Sheet, formatKopecks, parseKopecks } from '@/shared'
import type { MoneyAccount, JsonValue } from '@/api'
const props = defineProps<{ account: MoneyAccount; busy: boolean; error: string; save: (kind: string, body: Record<string, JsonValue | undefined>) => Promise<boolean> }>()
const emit = defineEmits<{ close: [] }>()
const amount = ref(''), formError = ref('')
const difference = computed(() => {
  try { return (BigInt(parseKopecks(amount.value)) - BigInt(props.account.balance)).toString() }
  catch { return null }
})
async function submit() {
  if (props.busy) return
  formError.value = ''
  try {
    if (await props.save('reconcile', { account_id: props.account.id, actual_balance: parseKopecks(amount.value) })) emit('close')
  } catch (cause) { formError.value = cause instanceof Error ? cause.message : 'Проверьте сумму.' }
}
</script>
<template>
  <Sheet :open="true" :title="account.kind === 'investment' ? 'Обновить стоимость' : 'Сверить остаток'" @close="$emit('close')">
    <form class="stack" @submit.prevent="submit">
      <strong>{{ account.name }}</strong>
      <label class="field">Сколько сейчас на счёте, ₽<input v-model="amount" class="input" inputmode="decimal" autofocus :disabled="busy" /><small v-if="formError" class="error">{{ formError }}</small></label>
      <p class="muted">Расчётный остаток: {{ formatKopecks(account.balance) }}<template v-if="difference !== null"> · Разница: {{ formatKopecks(difference) }}</template></p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <Button type="submit" :disabled="busy">Сохранить</Button>
    </form>
  </Sheet>
</template>
