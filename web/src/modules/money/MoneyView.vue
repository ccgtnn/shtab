<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Button, Card, Sheet, Icon, formatKopecks } from '@/shared'
import { useMoney } from './useMoney'
import type { MoneyTransaction } from '@/api'
import OperationSheet from './OperationSheet.vue'
import ReconcileSheet from './ReconcileSheet.vue'
import AccountForm from './AccountForm.vue'
import { accountKinds, dayLabel, monthLabel, shiftMonth, shareWidth, transactionAccount, transactionAmount, transactionLabel } from './presentation'
const vm = reactive(useMoney())
const setup = ref(false), initialized = ref(false), selectedDebt = ref<string | null>(null)
watch(() => vm.snapshot, data => {
  if (data && !initialized.value) { setup.value = !data.accounts.length; initialized.value = true }
}, { immediate: true })
const debt = computed(() => vm.snapshot?.debts.find(d => d.id === selectedDebt.value))
const expenses = computed(() => [...(vm.snapshot?.expenses_by_category ?? [])].sort((a, b) => BigInt(a.amount) > BigInt(b.amount) ? -1 : BigInt(a.amount) < BigInt(b.amount) ? 1 : 0))
const busy = computed(() => vm.loading || vm.saving)
const operationOpen = ref(false), editing = ref<MoneyTransaction | null>(null), accountId = ref<string | null>(null)
const reconcileAccount = computed(() => vm.snapshot?.accounts.find(a => a.id === accountId.value))
function openOperation(tx: MoneyTransaction | null = null) { editing.value = tx; operationOpen.value = true }
function removeOperation(id: string) { vm.removeTransaction(id); operationOpen.value = false }
</script>
<template>
  <div class="stack money-page">
    <div class="panel-heading"><h1>Деньги</h1><Button v-if="vm.snapshot?.accounts.some(a => !a.archived_at) && !setup" tone="blue" :disabled="busy" @click="openOperation()">+ операция</Button></div>
    <p v-if="vm.error" role="alert" class="error">{{ vm.error }} <button class="text-button" :disabled="busy" @click="vm.refresh">Повторить</button></p>
    <p v-if="vm.pending" class="offline-notice" role="status">Записи ожидают отправки. Остатки — по последним данным сервера.</p>
    <p v-if="vm.notice" class="muted" role="status">{{ vm.notice }}</p>
    <p v-if="vm.loading && !vm.snapshot" class="muted">Загрузка…</p>
    <template v-if="vm.snapshot">
      <Card v-if="setup || !vm.snapshot.accounts.length" title="Добавьте счета">
        <div class="stack">
          <p class="muted">Укажите, сколько денег сейчас на каждом счёте. Можно добавить несколько подряд.</p>
          <div v-for="account in vm.snapshot.accounts" :key="account.id" class="money-row"><span>{{ account.name }}</span><strong>{{ formatKopecks(account.balance) }}</strong></div>
          <AccountForm :busy="busy" :save="body => vm.write('account_create', body)" />
          <Button v-if="vm.snapshot.accounts.length" :disabled="busy" @click="setup = false">Готово</Button>
        </div>
      </Card>
      <template v-else>
        <Card class="money-totals">
          <div class="money-total" data-test="total"><span class="muted">Всего есть</span><strong>{{ formatKopecks(vm.snapshot.total_balance) }}</strong></div>
          <div class="money-total" data-test="expense"><span class="muted">Потрачено за месяц</span><strong>{{ formatKopecks(vm.snapshot.expense_total) }}</strong></div>
          <div v-if="vm.snapshot.debts.length" class="money-total" data-test="debt"><span class="muted">Долг: осталось</span><strong>{{ formatKopecks(vm.snapshot.debt_remaining) }}</strong></div>
        </Card>
        <div class="money-month">
          <button type="button" aria-label="Предыдущий месяц" :disabled="busy" @click="vm.selectMonth(shiftMonth(vm.snapshot.month, -1))">‹</button>
          <strong>{{ monthLabel(vm.snapshot.month) }}</strong>
          <button type="button" aria-label="Следующий месяц" :disabled="busy || vm.snapshot.month.slice(0, 7) >= vm.snapshot.today.slice(0, 7)" @click="vm.selectMonth(shiftMonth(vm.snapshot.month, 1))">›</button>
        </div>
        <Card>
          <div class="panel-heading"><h2>Счета</h2><RouterLink to="/more/money">Настроить</RouterLink></div>
          <button v-for="account in vm.snapshot.accounts" :key="account.id" type="button" class="money-row money-clickable" :disabled="busy" @click="accountId = account.id">
            <span class="money-icon"><Icon :name="account.kind" /></span>
            <span class="money-description">{{ account.name }}<small class="muted">{{ accountKinds[account.kind] }}<template v-if="account.archived_at"> · архив</template><template v-if="account.kind === 'investment'"> · {{ account.valuation_date ? 'оценка на ' + dayLabel(account.valuation_date) : 'расчётный остаток' }}</template></small></span>
            <strong>{{ formatKopecks(account.balance) }}</strong>
          </button>
        </Card>
        <Card title="Расходы по категориям">
          <p v-if="!expenses.length" class="muted">Расходов за месяц нет.</p>
          <div v-for="item in expenses" :key="item.category_id" class="money-category">
            <div class="money-row"><span>{{ item.name }}</span><strong>{{ formatKopecks(item.amount) }}</strong></div>
            <div class="money-share" aria-hidden="true"><i :style="{ width: shareWidth(item.amount, vm.snapshot.expense_total) + '%' }" /></div>
          </div>
        </Card>
        <Card title="Операции месяца">
          <p v-if="!vm.transactions.length" class="muted">Операций за месяц нет.</p>
          <button v-for="tx in vm.transactions.slice(0, 30)" :key="tx.id" type="button" class="money-row money-clickable" :disabled="busy" @click="openOperation(tx)">
            <span class="money-description">{{ transactionLabel(tx, vm.snapshot) }}<small class="muted">{{ dayLabel(tx.date) }} · {{ transactionAccount(tx, vm.snapshot) }}</small><small v-if="tx.note" class="muted">{{ tx.note }}</small></span>
            <strong :class="'money-' + tx.kind">{{ transactionAmount(tx) }}</strong>
          </button>
          <div v-for="id in vm.undoIds" :key="id" class="row" role="status"><span class="muted">Удалено ·</span><button type="button" class="text-button" @click="vm.undoRemoval(id)">Отменить</button></div>
        </Card>
        <Card v-if="vm.snapshot.debts.length" title="Долги">
          <button v-for="item in vm.snapshot.debts" :key="item.id" class="money-row money-debt" type="button" @click="selectedDebt = item.id">
            <span class="money-description">{{ item.name }}<small class="muted">Выплачено {{ formatKopecks(item.paid) }} из {{ formatKopecks(item.initial_amount) }}</small></span>
            <strong>{{ formatKopecks(item.remaining) }}</strong>
          </button>
        </Card>
      </template>
      <OperationSheet v-if="operationOpen" :open="true" :snapshot="vm.snapshot" :transaction="editing" :busy="busy" :error="vm.error" :save="vm.write" @close="operationOpen = false" @remove="removeOperation" />
      <ReconcileSheet v-if="reconcileAccount" :account="reconcileAccount" :busy="busy" :error="vm.error" :save="vm.write" @close="accountId = null" />
      <Sheet :open="!!debt" :title="debt?.name ?? 'Долг'" @close="selectedDebt = null">
        <template v-if="debt">
          <p>Осталось {{ formatKopecks(debt.remaining) }}</p>
          <h3>История выплат</h3>
          <p v-if="!debt.payments.length" class="muted">Выплат пока нет.</p>
          <div v-for="payment in debt.payments" :key="payment.id" class="money-row"><span>{{ dayLabel(payment.date) }}<small v-if="payment.note" class="muted">{{ payment.note }}</small></span><strong>{{ formatKopecks(payment.amount) }}</strong></div>
        </template>
      </Sheet>
    </template>
  </div>
</template>
