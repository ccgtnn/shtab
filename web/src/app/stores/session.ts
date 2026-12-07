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
  const verified=ref(false),loading=ref(false),slow=ref(false)
  let attempt=0
  let timer:ReturnType<typeof globalThis.setTimeout>|undefined
  function initialize(retry=false) {
    if(initialization&&!retry)return initialization
    const run=++attempt
    loading.value=true;slow.value=false;error.value=''
    globalThis.clearTimeout(timer)
    timer=globalThis.setTimeout(()=>{if(run===attempt)slow.value=true},5000)
    unsubscribe?.()
    unsubscribe=authRepository.onChange(next=>{
      version++;session.value=next;verified.value=true;loading.value=false;slow.value=false
      globalThis.clearTimeout(timer)
    })
    const currentVersion=version
    initialization=(async()=>{
      try{
        const initial=await authRepository.session()
        if(run!==attempt||currentVersion!==version)return
        session.value=initial;verified.value=true
      }catch(cause){
        if(run!==attempt)return
        initialization=undefined
        error.value=cause instanceof Error?cause.message:'Не удалось проверить вход.'
      }finally{
        if(run===attempt){loading.value=false;slow.value=false;globalThis.clearTimeout(timer)}
      }
    })()
    return initialization
  }
  async function signIn(email: string, password: string) {
    error.value = ''
    session.value = await authRepository.signIn(email, password)
    verified.value=true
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
  function dispose() { attempt++;globalThis.clearTimeout(timer);unsubscribe?.() }
  return { session, error, verified,loading,slow, initialize, signIn, signOut, dispose }
})
