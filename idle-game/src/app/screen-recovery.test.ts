import { afterEach,expect,it,vi } from 'vitest'
import { createScreenRefresh } from './screen-recovery'
afterEach(()=>vi.useRealTimers())
function registration(waiting=false){return {update:vi.fn(async()=>{}),waiting:waiting?{}:null,installing:null} as unknown as ServiceWorkerRegistration}
it('installs a waiting update using the normal update flow, once for a double click',async()=>{
 const reg=registration(true),install=vi.fn(async()=>{}),reload=vi.fn()
 const refresh=createScreenRefresh(()=>reg,install,reload)
 await Promise.all([refresh(),refresh()])
 expect(reg.update).toHaveBeenCalledOnce();expect(install).toHaveBeenCalledOnce();expect(reload).not.toHaveBeenCalled()
})
it('reloads when there is no new worker, including missing registration and offline checks',async()=>{
 for(const reg of [registration(),undefined,registration()]){
  if(reg)vi.mocked(reg.update).mockRejectedValueOnce(new Error('offline'))
  const install=vi.fn(),reload=vi.fn()
  await createScreenRefresh(()=>reg,install,reload)()
  expect(reload).toHaveBeenCalledOnce();expect(install).not.toHaveBeenCalled()
 }
})
it('limits a hung update check to five seconds',async()=>{
 vi.useFakeTimers()
 const reg=registration(),reload=vi.fn()
 vi.mocked(reg.update).mockImplementation(()=>new Promise(()=>{}))
 const done=createScreenRefresh(()=>reg,vi.fn(),reload)()
 await vi.advanceTimersByTimeAsync(4999);expect(reload).not.toHaveBeenCalled()
 await vi.advanceTimersByTimeAsync(1);await done;expect(reload).toHaveBeenCalledOnce()
})
it('waits for a discovered worker to finish installing within the deadline',async()=>{
 const worker=new EventTarget() as ServiceWorker
 Object.defineProperty(worker,'state',{value:'installing',writable:true})
 const reg=registration(),install=vi.fn(async()=>{}),reload=vi.fn()
 Object.defineProperty(reg,'installing',{value:worker})
 const done=createScreenRefresh(()=>reg,install,reload)()
 await Promise.resolve()
 Object.defineProperty(reg,'waiting',{value:worker})
 Object.defineProperty(worker,'state',{value:'installed'})
 worker.dispatchEvent(new Event('statechange'));await done
 expect(install).toHaveBeenCalledOnce();expect(reload).not.toHaveBeenCalled()
})
