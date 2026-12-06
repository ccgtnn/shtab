import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { authRepository, moneyRepository, writeService, type JsonValue, type MoneySnapshot, type WriteOperation } from '@/api'

export function useMoney(autoLoad = true) {
  const snapshot = ref<MoneySnapshot | null>(null), loading = ref(autoLoad), writes = ref(0)
  const saving = computed(() => writes.value > 0)
  const pending = ref(false), error = ref(''), notice = ref('')
  let userId = '', generation = 0, disposed = false, started = autoLoad
  const removals = reactive(new Map<string, 'undo' | 'sending' | 'queued'>())
  const timers = new Map<string, ReturnType<typeof globalThis.setTimeout>>()
  const transactions = computed(() => (snapshot.value?.transactions ?? []).filter(tx => !removals.has(tx.id)))
  const undoIds = computed(() => [...removals].filter(([, status]) => status === 'undo').map(([id]) => id))
  async function load(month?: string) {
    const request = ++generation
    loading.value = true
    try {
      const data = await moneyRepository.load(month)
      if (!disposed && request === generation) {
        snapshot.value = data
        if (!pending.value) for (const [id, status] of removals) if (status === 'queued') removals.delete(id)
      }
    } catch (cause) {
      if (!disposed && request === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить деньги.'
    } finally {
      if (!disposed && request === generation) loading.value = false
    }
  }
  async function refresh() {
    if (saving.value || disposed) return
    started = true
    error.value = ''
    try {
      const session = await authRepository.session()
      if (disposed) return
      if (!session) { snapshot.value = null; loading.value = false; return }
      if (userId && userId !== session.userId) snapshot.value = null
      userId = session.userId
      const result = await writeService.flush(userId)
      if (disposed) return
      pending.value = result.pending
      await load(snapshot.value?.month)
      if (!disposed && result.errors.size && !result.pending) error.value = 'Часть записей отклонена. Проверьте «Ещё → Неотправленные записи».'
    } catch (cause) {
      if (!disposed) { error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить деньги.'; loading.value = false }
    }
  }
  async function selectMonth(month: string) {
    if (!snapshot.value || saving.value || loading.value || month > snapshot.value.today.slice(0, 7) + '-01') return
    error.value = ''
    await load(month)
  }
  function operation(kind: string, body: Record<string, JsonValue | undefined>, date?: string): WriteOperation | null {
    if (disposed || !userId || !snapshot.value) return null
    const today = snapshot.value.today
    const chosen = kind === 'tx_create' || kind === 'tx_update' ? date ?? today : today
    if (!/^\d{4}-\d{2}-\d{2}$/.test(chosen) || chosen > today) return null
    return { id: crypto.randomUUID(), userId, date: chosen, kind, body, eventAt: new Date().toISOString(), module: 'money-v4a' }
  }
  async function submit(op: WriteOperation) {
    writes.value++; error.value = ''; notice.value = ''
    try {
      const result = await writeService.submit(op)
      if (disposed) return { ok: true, pending: result.pending }
      pending.value = result.pending
      if (result.pending) notice.value = 'Запись сохранена на устройстве и ожидает отправки.'
      else { notice.value = 'Сохранено'; await load(snapshot.value?.month) }
      return { ok: true, pending: result.pending }
    } catch (cause) {
      if (!disposed) error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return { ok: false, pending: false }
    } finally { writes.value-- }
  }
  async function write(kind: string, body: Record<string, JsonValue | undefined>, date?: string) {
    if (saving.value || loading.value) return false
    const op = operation(kind, body, date)
    if (!op) { error.value = 'Проверьте дату и подключение.'; return false }
    return (await submit(op)).ok
  }
  function removeTransaction(id: string) {
    if (saving.value || loading.value || !transactions.value.some(tx => tx.id === id)) return
    const op = operation('tx_delete', { id })
    if (!op) return
    removals.set(id, 'undo')
    timers.set(id, globalThis.setTimeout(async () => {
      timers.delete(id); removals.set(id, 'sending')
      // A route change does not cancel a requested deletion; verify the captured owner.
      if (disposed) {
        try { if ((await authRepository.session())?.userId === op.userId) await writeService.submit(op) }
        catch { /* Queue retains any durable failed write. */ }
        return
      }
      const result = await submit(op)
      if (result.ok && (result.pending || snapshot.value?.transactions.some(tx => tx.id === id))) removals.set(id, 'queued')
      else removals.delete(id)
    }, 4000))
  }
  function undoRemoval(id: string) {
    const timer = timers.get(id)
    if (timer === undefined) return
    globalThis.clearTimeout(timer); timers.delete(id); removals.delete(id)
  }
  function reconnect() { if (started) void refresh() }
  onMounted(() => {
    if (autoLoad) void refresh()
    globalThis.addEventListener('online', reconnect)
  })
  onBeforeUnmount(() => {
    disposed = true; generation++
    globalThis.removeEventListener('online', reconnect)
  })
  return { snapshot, loading, saving, pending, error, notice, refresh, selectMonth, write, transactions, undoIds, removeTransaction, undoRemoval }
}
