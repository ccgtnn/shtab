<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Card, Sheet, formatKopecks, parseKopecks } from '@/shared'
import type { MoneyAccount } from '@/api'
import AccountForm from './AccountForm.vue'
import { useMoney } from './useMoney'
import { accountKinds } from './presentation'
const vm = reactive(useMoney())
const busy = computed(() => vm.loading || vm.saving)
const editing = ref<MoneyAccount | null>(null), name = ref(''), formError = ref('')
const debt = reactive({ name: '', amount: '' })
const debtError = ref('')
function openEdit(account: MoneyAccount) { editing.value = account; name.value = account.name; formError.value = '' }
async function rename() {
  if (!editing.value || busy.value) return
  const value = name.value.trim()
  if (!value || value.length > 100) { formError.value = 'Введите название (до 100 символов).'; return }
  if (await vm.write('account_update', { id: editing.value.id, name: value })) editing.value = null
}
async function addDebt() {
  if (busy.value) return
  debtError.value = ''
  try {
    const title = debt.name.trim(), initial_amount = parseKopecks(debt.amount)
    if (!title || title.length > 100 || initial_amount === '0') throw new Error('Введите название и положительную сумму долга.')
    if (await vm.write('debt_create', { id: crypto.randomUUID(), name: title, initial_amount })) {
      debt.name = ''; debt.amount = ''
    }
  } catch (cause) { debtError.value = cause instanceof Error ? cause.message : 'Проверьте значения.' }
}
</script>
<template>
  <div class="stack money-page">
    <RouterLink to="/more">‹ Настройки</RouterLink>
    <h1>Счета и долги</h1>
    <p v-if="vm.error" class="error" role="alert">{{ vm.error }} <button class="text-button" :disabled="busy" @click="vm.refresh">Повторить</button></p>
    <p v-if="vm.pending" role="status" class="offline-notice">Записи ожидают отправки. Показаны последние данные сервера.</p>
    <p v-if="vm.notice" class="muted" role="status">{{ vm.notice }}</p>
    <p v-if="vm.loading && !vm.snapshot" class="muted">Загрузка…</p>
    <template v-if="vm.snapshot">
      <Card title="Счета">
        <div class="stack">
          <div v-for="account in vm.snapshot.accounts" :key="account.id" class="money-setting-row">
            <div class="money-row"><span class="money-description">{{ account.name }}<small class="muted">{{ accountKinds[account.kind] }}<template v-if="account.archived_at"> · архив</template></small></span><strong>{{ formatKopecks(account.balance) }}</strong></div>
            <div class="row"><button type="button" class="text-button" :disabled="busy" @click="openEdit(account)">Переименовать</button><button type="button" class="text-button" :disabled="busy" @click="vm.write('account_archive', { id: account.id, archived: !account.archived_at })">{{ account.archived_at ? 'Вернуть из архива' : 'Архивировать' }}</button></div>
          </div>
          <AccountForm :busy="busy" :save="body => vm.write('account_create', body)" />
        </div>
      </Card>
      <Card title="Долги">
        <div class="stack">
          <div v-for="item in vm.snapshot.debts" :key="item.id" class="money-row"><span>{{ item.name }}</span><strong>{{ formatKopecks(item.remaining) }}</strong></div>
          <form class="stack" @submit.prevent="addDebt">
            <label class="field">Название долга<input v-model="debt.name" class="input" maxlength="100" required :disabled="busy" /></label>
            <label class="field">Исходная сумма, ₽<input v-model="debt.amount" class="input" inputmode="decimal" required :disabled="busy" /></label>
            <p v-if="debtError" class="error" role="alert">{{ debtError }}</p>
            <Button type="submit" tone="blue" :disabled="busy">Добавить долг</Button>
          </form>
        </div>
      </Card>
    </template>
    <Sheet :open="!!editing" title="Переименовать счёт" @close="editing = null">
      <form class="stack" @submit.prevent="rename">
        <label class="field">Название<input v-model="name" class="input" maxlength="100" required :disabled="busy" /></label>
        <p v-if="formError || vm.error" class="error" role="alert">{{ formError || vm.error }}</p>
        <Button type="submit" :disabled="busy">Сохранить</Button>
      </form>
    </Sheet>
  </div>
</template>
