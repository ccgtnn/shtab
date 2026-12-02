import { ref } from 'vue'
import { defineStore } from 'pinia'
import { authRepository, type UserSession } from '@/api'
import { draftsFor, writeQueue } from '@/shared'

export const useSessionStore = defineStore('session', () => {
  const session = ref<UserSession | null>(null)
  const error = ref('')
  let initialization: Promise<void> | undefined
  let unsubscribe: (() => void) | undefined
  let version = 0
  function initialize() {
    return initialization ??= (async () => {
      error.value = ''
      unsubscribe?.()
      unsubscribe = authRepository.onChange((next) => { version++; session.value = next })
      const currentVersion = version
      const initial = await authRepository.session()
      if (currentVersion === version) session.value = initial
    })().catch((cause) => {
      initialization = undefined
      error.value = cause instanceof Error ? cause.message : 'Не удалось проверить вход.'
    })
  }
  async function signIn(email: string, password: string) {
    error.value = ''
    session.value = await authRepository.signIn(email, password)
  }
  async function signOut() {
    const userId = session.value?.userId
    await authRepository.signOut()
    session.value = null
    if (userId) {
      draftsFor(userId).clear()
      await writeQueue.clearUser(userId)
    }
  }
  function dispose() { unsubscribe?.() }
  return { session, error, initialize, signIn, signOut, dispose }
})
