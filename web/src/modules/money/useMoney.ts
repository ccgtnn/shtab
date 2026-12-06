import { onBeforeUnmount, onMounted, ref } from 'vue'
import { authRepository, moneyRepository, writeService, type JsonValue, type MoneySnapshot } from '@/api'

export function useMoney() {
  const snapshot = ref<MoneySnapshot | null>(null), loading = ref(true), saving = ref(false)
  const pending = ref(false), error = ref(''), notice = ref('')
  let userId = '', generation = 0, disposed = false
  async function load(month?: string) {
    const request = ++generation
    loading.value = true
    try {
      const data = await moneyRepository.load(month)
      if (!disposed && request === generation) snapshot.value = data
    } catch (cause) {
      if (!disposed && request === generation) error.value = cause instanceof Error ? cause.message : 'Не удалось загрузить деньги.'
    } finally {
      if (!disposed && request === generation) loading.value = false
    }
  }
  async function refresh() {
    if (saving.value || disposed) return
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
  async function write(kind: string, body: Record<string, JsonValue | undefined>) {
    if (disposed || saving.value || loading.value || !userId || !snapshot.value) return false
    saving.value = true; error.value = ''; notice.value = ''
    try {
      const result = await writeService.submit({
        id: crypto.randomUUID(), userId, date: snapshot.value.today, kind, body,
        eventAt: new Date().toISOString(), module: 'money-v4a',
      })
      if (disposed) return true
      pending.value = result.pending
      if (result.pending) notice.value = 'Запись сохранена на устройстве и ожидает отправки.'
      else { notice.value = 'Сохранено'; await load(snapshot.value.month) }
      return true
    } catch (cause) {
      if (!disposed) error.value = cause instanceof Error ? cause.message : 'Не удалось сохранить запись.'
      return false
    } finally { saving.value = false }
  }
  onMounted(() => {
    void refresh()
    globalThis.addEventListener('online', refresh)
  })
  onBeforeUnmount(() => {
    disposed = true; generation++
    globalThis.removeEventListener('online', refresh)
  })
  return { snapshot, loading, saving, pending, error, notice, refresh, selectMonth, write }
}
