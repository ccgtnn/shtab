import type { InjectionKey } from 'vue'

export interface ScreenRecovery { home:()=>void; refresh:()=>Promise<void> }
export const screenRecoveryKey:InjectionKey<ScreenRecovery>=Symbol('screen-recovery')

/** The update check has one deadline, including an installing worker. Never clears storage. */
export function createScreenRefresh(
 registration:()=>ServiceWorkerRegistration|undefined,
 install:()=>Promise<void>,
 reload:()=>void,
){
 const controller=new AbortController()
 let running=false
 return async()=>{
  if(running)return
  running=true
  let timer:ReturnType<typeof setTimeout>|undefined
  try{
   const reg=registration()
   if(reg){
    await Promise.race([
     (async()=>{
      try{await reg.update()}catch{ /* Offline or an unavailable update endpoint: reload below. */ }
      if(reg.installing&&!reg.waiting){
       await new Promise<void>(resolve=>{
        const worker=reg.installing!
        const changed=()=>{if(worker.state==='installed'||worker.state==='redundant'){worker.removeEventListener('statechange',changed);resolve()}}
        worker.addEventListener('statechange',changed,{signal:controller.signal})
        changed()
       })
      }
     })(),
     new Promise<void>(resolve=>{timer=setTimeout(resolve,5000)}),
    ])
   }
   if(reg?.waiting)await install()
   else reload()
  }catch{reload()}
  finally{clearTimeout(timer);controller.abort()}
  // Keep the guard until navigation/reload. A second click must not start another update.
 }
}
