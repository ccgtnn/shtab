/** Bound auth HTTP requests while preserving the SDK's retryable network-error path. */
export const authFetch:typeof globalThis.fetch=async(input,init)=>{
  const url=typeof input==='string'?input:input instanceof URL?input.href:input.url
  if(!new URL(url).pathname.startsWith('/auth/v1/'))return globalThis.fetch(input,init)
  const controller=new AbortController()
  const original=init?.signal??(input instanceof Request?input.signal:undefined)
  const abort=()=>controller.abort(original?.reason)
  if(original?.aborted)abort()
  else original?.addEventListener('abort',abort,{once:true})
  let timer:ReturnType<typeof globalThis.setTimeout>|undefined
  try{
    const timeout=new Promise<never>((_,reject)=>{
      timer=globalThis.setTimeout(()=>{
        controller.abort()
        reject(new TypeError('Auth request timed out'))
      },8000)
    })
    return await Promise.race([globalThis.fetch(input,{...init,signal:controller.signal}),timeout])
  }finally{
    globalThis.clearTimeout(timer)
    original?.removeEventListener('abort',abort)
  }
}
