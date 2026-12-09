import { inject, onBeforeUnmount, onMounted, ref, type InjectionKey, type Ref } from 'vue'

export interface PwaUpdateStatus {
  checking: Readonly<Ref<boolean>>
  checked: Readonly<Ref<boolean>>
  hasUpdate: Readonly<Ref<boolean>>
  checkForUpdate: (manual?: boolean) => Promise<void>
}
export const pwaUpdateKey: InjectionKey<PwaUpdateStatus> = Symbol('pwa-update')
export function createUpdateChecker(registration: () => ServiceWorkerRegistration | null | undefined, now = () => Date.now()) {
  const checking = ref(false), checked = ref(false)
  let running: Promise<void> | null = null, lastCheck = -Infinity
  function checkForUpdate(manual = false): Promise<void> {
    if (running) return running
    const reg = registration()
    if (!manual && now() - lastCheck < 60_000) return Promise.resolve()
    if (reg) lastCheck = now()
    checking.value = true
    checked.value = false
    running = Promise.resolve().then(async () => {
      try { if (reg) { await reg.update(); checked.value = true } } catch { /* Network failures are retried by a later check. */ }
      finally { checking.value = false; running = null }
    })
    return running
  }
  return { checking, checked, checkForUpdate }
}
export function usePwaUpdates(registration: () => ServiceWorkerRegistration | null | undefined) {
  const checker = createUpdateChecker(registration)
  let timer: ReturnType<typeof globalThis.setInterval> | undefined
  const visible = () => {
    if (globalThis.document.visibilityState === 'visible') void checker.checkForUpdate()
  }
  onMounted(() => {
    globalThis.document.addEventListener('visibilitychange', visible)
    timer = globalThis.setInterval(visible, 15 * 60_000)
  })
  onBeforeUnmount(() => {
    globalThis.document.removeEventListener('visibilitychange', visible)
    globalThis.clearInterval(timer)
  })
  return checker
}
export function useUpdateStatus(): PwaUpdateStatus {
  return inject(pwaUpdateKey, null) ?? { checking: ref(false), checked: ref(false), hasUpdate: ref(false), checkForUpdate: async () => {} }
}

