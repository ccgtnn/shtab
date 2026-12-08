import { defineAsyncComponent,defineComponent,h,onErrorCaptured,ref,type Component } from 'vue'
import ScreenFailure from './ScreenFailure.vue'

/** Vue 3.5.46 ErrorTypeStrings / ErrorCodes (including production error-reference URLs). */
export function classifyScreenError(info:string):'load'|'render'|'action'{
 if(info==='async component loader'||info==='https://vuejs.org/error-reference/#runtime-13')return 'load'
 switch(info){
  case 'setup function':
  case 'render function':
  case 'component update':
  case 'https://vuejs.org/error-reference/#runtime-0':
  case 'https://vuejs.org/error-reference/#runtime-1':
  case 'https://vuejs.org/error-reference/#runtime-15':return 'render'
  default:return 'action'
 }
}

/** Each mount owns its loader and boundary, so leaving a failed screen permits a fresh attempt. */
export function lazyScreen(loader:()=>Promise<Component|{default:Component}>){
 return defineComponent({
  name:'LazyScreen',inheritAttrs:false,
  setup(_, {attrs,slots}){
   const renderError=ref(false)
   const screen=defineAsyncComponent({
    loader,delay:200,timeout:15_000,
    loadingComponent:defineComponent({setup:()=>()=>h('p',{role:'status',class:'ship-placeholder'},'Загрузка…')}),
    errorComponent:ScreenFailure,
    onError(_error,retry,fail,attempts){if(attempts===1)retry();else fail()},
   })
   onErrorCaptured((_error,_instance,info)=>{
    // Never log the exception, component props, or state: these may contain user data.
    const kind=classifyScreenError(info)
    if(kind==='load')return false
    if(kind==='render'){
     console.error('[screen] Rendering failed')
     renderError.value=true
    }else console.error('[screen] Action failed')
    return false
   })
   return ()=>renderError.value?h(ScreenFailure,{renderError:true}):h(screen,attrs,slots)
  },
 })
}
