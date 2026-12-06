<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Sheet, formatKopecks, parseKopecks } from '@/shared'
import type { JsonValue, MoneySnapshot, MoneyTransaction, MoneyTransactionKind } from '@/api'
const props = defineProps<{
  open: boolean; snapshot: MoneySnapshot | null; transaction?: MoneyTransaction | null
  busy: boolean; error: string
  save: (kind: string, body: Record<string, JsonValue | undefined>, date?: string) => Promise<boolean>
}>()
const emit = defineEmits<{ close: []; remove: [id: string] }>()
const kinds: { id: MoneyTransactionKind; label: string }[] = [
  { id: 'expense', label: 'Расход' }, { id: 'income', label: 'Доход' },
  { id: 'transfer', label: 'Перевод' }, { id: 'debt_payment', label: 'Выплата долга' },
]
const form = reactive({ kind: 'expense' as MoneyTransactionKind, amount: '', account: '', to: '', category: '', debt: '', date: '', note: '', direction: 'in' as 'in' | 'out' })
const errors = ref<Record<string, string>>({})
const amountInput = ref<HTMLInputElement>()
const accounts = computed(() => (props.snapshot?.accounts ?? []).filter(a => !a.archived_at || a.id === props.transaction?.account_id || a.id === props.transaction?.to_account_id))
const debts = computed(() => (props.snapshot?.debts ?? []).filter(d => !d.closed_at || d.id === props.transaction?.debt_id))
const categories = computed(() => {
  const recent = form.kind === 'expense' ? props.snapshot?.recent_expense_categories ?? [] : []
  const rank = (id: string) => { const i = recent.indexOf(id); return i < 0 ? recent.length : i }
  return (props.snapshot?.categories ?? []).filter(c => c.direction === form.kind && (!c.archived_at || c.id === props.transaction?.category_id))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.sort_order - b.sort_order || a.id.localeCompare(b.id))
})
const choices = computed(() => props.transaction?.kind === 'adjustment' ? [...kinds, { id: 'adjustment' as const, label: 'Корректировка' }] : kinds)
let initialized = false
watch(() => [props.open, props.snapshot] as const, async ([open, snapshot]) => {
  if (!open) { initialized = false; return }
  if (!snapshot || initialized) return
  initialized = true
  const tx = props.transaction
  const active = snapshot.accounts.filter(a => !a.archived_at)
  Object.assign(form, {
    kind: tx?.kind ?? 'expense', amount: tx ? formatKopecks(tx.amount).replace(' ₽', '') : '',
    account: tx?.account_id ?? active.find(a => a.kind === 'card')?.id ?? active[0]?.id ?? '',
    to: tx?.to_account_id ?? '', category: tx?.category_id ?? '',
    debt: tx?.debt_id ?? (debts.value.length === 1 ? debts.value[0]?.id ?? '' : ''),
    date: tx?.date ?? snapshot.today, note: tx?.note ?? '', direction: tx?.direction ?? 'in',
  })
  errors.value = {}
  await nextTick(); amountInput.value?.focus()
}, { immediate: true })
function selectKind(kind: MoneyTransactionKind) {
  form.kind = kind
  if (!categories.value.some(c => c.id === form.category)) form.category = ''
  if (kind === 'debt_payment' && debts.value.length === 1) form.debt = debts.value[0]?.id ?? ''
  errors.value = {}
}
async function submit() {
  if (props.busy || !props.snapshot) return
  const e: Record<string, string> = {}
  let amount = ''
  try { amount = parseKopecks(form.amount); if (amount === '0') e.amount = 'Введите сумму больше нуля.' }
  catch (cause) { e.amount = cause instanceof Error ? cause.message : 'Проверьте сумму.' }
  if (!accounts.value.some(a => a.id === form.account)) e.account = 'Выберите счёт.'
  if (form.kind === 'transfer' && (!accounts.value.some(a => a.id === form.to) || form.to === form.account)) e.to = 'Выберите другой счёт.'
  if ((form.kind === 'expense' || form.kind === 'income') && !categories.value.some(c => c.id === form.category)) e.category = 'Выберите категорию.'
  if (form.kind === 'debt_payment' && !debts.value.some(d => d.id === form.debt)) e.debt = 'Выберите долг.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || form.date > props.snapshot.today) e.date = 'Выберите дату не позже сегодня.'
  if (form.note.length > 500) e.note = 'Не больше 500 символов.'
  errors.value = e
  if (Object.keys(e).length) return
  const ok = await props.save(props.transaction ? 'tx_update' : 'tx_create', {
    id: props.transaction?.id ?? crypto.randomUUID(), kind: form.kind, amount, account_id: form.account,
    to_account_id: form.kind === 'transfer' ? form.to : null,
    category_id: form.kind === 'expense' || form.kind === 'income' ? form.category : null,
    debt_id: form.kind === 'debt_payment' ? form.debt : null,
    direction: form.kind === 'adjustment' ? form.direction : null, note: form.note.trim() || null,
  }, form.date)
  if (ok) emit('close')
}
</script>
<template>
  <Sheet :open="open" title="Операция" @close="$emit('close')">
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="!snapshot && busy" class="muted">Загрузка…</p>
    <p v-else-if="snapshot && !accounts.length" class="muted">Сначала добавьте счёт. <RouterLink to="/money">Деньги</RouterLink></p>
    <form v-else-if="snapshot" class="stack money-operation-form" novalidate @submit.prevent="submit">
      <div class="money-chips" aria-label="Тип операции">
        <button v-for="kind in choices" :key="kind.id" type="button" :aria-pressed="form.kind === kind.id" :disabled="busy" @click="selectKind(kind.id)">{{ kind.label }}</button>
      </div>
      <label class="field">Сумма, ₽<input ref="amountInput" v-model="form.amount" class="input" inputmode="decimal" autofocus :disabled="busy" /><small v-if="errors.amount" class="error">{{ errors.amount }}</small></label>
      <div v-if="form.kind === 'expense' || form.kind === 'income'" class="field">
        <span>Категория</span>
        <div class="money-chips"><button v-for="category in categories" :key="category.id" type="button" :aria-pressed="form.category === category.id" :disabled="busy" @click="form.category = category.id">{{ category.name }}</button></div>
        <small v-if="errors.category" class="error">{{ errors.category }}</small>
      </div>
      <label class="field">{{ form.kind === 'transfer' ? 'Откуда' : 'Счёт' }}<select v-model="form.account" class="input" data-test="operation-account" :disabled="busy"><option value="" disabled>Выберите счёт</option><option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.name }}</option></select><small v-if="errors.account" class="error">{{ errors.account }}</small></label>
      <label v-if="form.kind === 'transfer'" class="field">Куда<select v-model="form.to" class="input" data-test="operation-to" :disabled="busy"><option value="" disabled>Выберите счёт</option><option v-for="account in accounts" :key="account.id" :value="account.id">{{ account.name }}</option></select><small v-if="errors.to" class="error">{{ errors.to }}</small></label>
      <label v-if="form.kind === 'debt_payment'" class="field">Долг<select v-model="form.debt" class="input" :disabled="busy"><option value="" disabled>Выберите долг</option><option v-for="debt in debts" :key="debt.id" :value="debt.id">{{ debt.name }}</option></select><small v-if="errors.debt" class="error">{{ errors.debt }}</small></label>
      <label v-if="form.kind === 'adjustment'" class="field">Направление<select v-model="form.direction" class="input" :disabled="busy"><option value="in">Прибавить</option><option value="out">Вычесть</option></select></label>
      <label class="field">Дата<input v-model="form.date" type="date" class="input" :max="snapshot.today" :disabled="busy" /><small v-if="errors.date" class="error">{{ errors.date }}</small></label>
      <label class="field">Комментарий<textarea v-model="form.note" class="input" maxlength="500" rows="2" :disabled="busy" /><small v-if="errors.note" class="error">{{ errors.note }}</small></label>
      <div class="money-form-actions stack"><Button type="submit" :disabled="busy">Сохранить</Button><Button v-if="transaction" tone="red" :disabled="busy" @click="$emit('remove', transaction.id)">Удалить</Button></div>
    </form>
  </Sheet>
</template>
