import { onMounted,onBeforeUnmount,ref,watch } from 'vue'
const STORAGE_KEY='cs_prod_nback_speech'
export function useNbackSpeech(){
  const available=ref(false),enabled=ref(false)
  const synth=globalThis.speechSynthesis
  function voice(){return synth?.getVoices().find(v=>/^ru(?:-|$)/i.test(v.lang))}
  function refresh(){available.value=!!voice()&&typeof globalThis.SpeechSynthesisUtterance==='function'}
  onMounted(()=>{
    try{enabled.value=globalThis.localStorage.getItem(STORAGE_KEY)==='1'}catch{enabled.value=false}
    refresh();synth?.addEventListener('voiceschanged',refresh)
  })
  function cancel(){try{synth?.cancel()}catch{/* Speech is optional. */}}
  watch(enabled,value=>{try{globalThis.localStorage.setItem(STORAGE_KEY,value?'1':'0')}catch{/* Optional device setting. */}if(!value)cancel()})
  function speak(letter:string){
    if(!enabled.value||!available.value)return
    const selected=voice()
    if(!selected)return
    try{
      const utterance=new globalThis.SpeechSynthesisUtterance(letter)
      utterance.lang='ru-RU';utterance.voice=selected
      cancel();synth.speak(utterance)
    }catch{/* Keep the visual letter if speech fails. */}
  }
  onBeforeUnmount(()=>{synth?.removeEventListener('voiceschanged',refresh);cancel()})
  return {available,enabled,speak,cancel}
}
