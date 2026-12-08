import { defineAsyncComponent,defineComponent,h,onErrorCaptured,ref,type Component } from 'vue'
import ScreenFailure from './ScreenFailure.vue'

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
    if(info==='async component loader'||info==='https://vuejs.org/error-reference/#runtime-13')return false
    console.error('[screen] Rendering failed')
    renderError.value=true
    return false
   })
   return ()=>renderError.value?h(ScreenFailure,{renderError:true}):h(screen,attrs,slots)
  },
 })
}
