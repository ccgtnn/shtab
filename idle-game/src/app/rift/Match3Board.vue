<script setup lang="ts">
/* global Animation, Keyframe, PointerEvent, HTMLButtonElement */
import { onBeforeUnmount, ref, shallowRef } from 'vue'
import { MATCH3_SIZE, match3Adjacent, type Match3Step, type Match3Tile } from '../../engines'
import { artUrl } from '../ship/layout'

const props=defineProps<{
  initial:readonly Match3Tile[]
  disabled:boolean
  tiles:readonly {art:string;label:string}[]
  move:(from:number,to:number)=>readonly Match3Step[]|null|undefined
}>()

const emit=defineEmits<{animation:[boolean]}>()
const cells=shallowRef(props.initial)
const selected=ref<number|null>(null)
const animating=ref(false)
const tileElements=new Map<number,HTMLButtonElement>()
function setTile(index:number,element:unknown){
  if(element instanceof HTMLButtonElement)tileElements.set(index,element)
  else tileElements.delete(index)
}
let active:Animation[]=[]
let disposed=false
let pointer:{id:number;index:number;x:number;y:number}|null=null

onBeforeUnmount(()=>{
  disposed=true
  for(const animation of active)animation.cancel()
})

async function animate(indices:readonly number[],frames:(index:number)=>Keyframe[],duration:number) {
  active=indices.flatMap(index=>{
    const tile=tileElements.get(index)
    return tile?[tile.animate(frames(index),{duration,easing:'ease-out'})]:[]
  })
  await Promise.allSettled(active.map(animation=>animation.finished))
  active=[]
}

async function swap(from:number,to:number){
  if(props.disabled||animating.value||!match3Adjacent(from,to))return
  selected.value=null
  const steps=props.move(from,to)
  if(steps===undefined)return
  const reduceMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if(reduceMotion||typeof globalThis.Element.prototype.animate!=='function'){
    if(steps?.length)cells.value=steps.at(-1)!.cells
    return
  }

  const a=tileElements.get(from)?.getBoundingClientRect(),b=tileElements.get(to)?.getBoundingClientRect()
  if(!a||!b)return
  const dx=b.x-a.x,dy=b.y-a.y
  animating.value=true
  if(steps)emit('animation',true)
  try {
    const swapFrames=(i:number):Keyframe[]=>{
      const direction=i===from?1:-1
      const destination={transform:`translate(${direction*dx}px,${direction*dy}px)`}
      return steps?[{transform:'none'},destination]:[{transform:'none'},destination,{transform:'none'}]
    }
    await animate([from,to],swapFrames,steps?90:135)
    for(const step of steps??[]){
      if(disposed)return
      if(step.kind==='cascade'){
        await animate(step.removed,()=>[{opacity:1,transform:'scale(1)'},{opacity:0,transform:'scale(.65)'}],65)
        if(disposed)return
      }
      cells.value=step.cells
      if(step.kind!=='swap'){
        const entering=step.kind==='cascade'?step.cells.flatMap((_,i)=>
          step.removed.some(removed=>removed%MATCH3_SIZE===i%MATCH3_SIZE&&removed>=i)?[i]:[]):step.cells.map((_,i)=>i)
        await animate(entering,()=>[{opacity:.35,transform:'translateY(-7px)'},{opacity:1,transform:'none'}],65)
      }
    }
  } finally {
    animating.value=false
    if(steps&&!disposed)emit('animation',false)
  }
}

function tap(index:number){
  if(props.disabled||animating.value)return
  if(selected.value!==null&&match3Adjacent(selected.value,index))void swap(selected.value,index)
  else selected.value=selected.value===index?null:index
}

function start(event:PointerEvent,index:number){
  if(props.disabled||animating.value||pointer||event.button!==0)return
  pointer={id:event.pointerId,index,x:event.clientX,y:event.clientY}
  const tile=event.currentTarget as HTMLButtonElement
  tile.setPointerCapture?.(event.pointerId)
}

function end(event:PointerEvent){
  const start=pointer
  if(!start||start.id!==event.pointerId)return
  pointer=null
  const dx=event.clientX-start.x,dy=event.clientY-start.y
  if(Math.max(Math.abs(dx),Math.abs(dy))<16){tap(start.index);return}
  const offset=Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):MATCH3_SIZE*Math.sign(dy)
  void swap(start.index,start.index+offset)
}
</script>

<template>
  <div class="rift-board" aria-label="Поле три в ряд" role="group" @pointerup="end" @pointercancel="pointer=null" @lostpointercapture="pointer=null">
    <button v-for="(tile,index) in cells" :key="index"
      :ref="el=>setTile(index,el)"
      type="button" class="rift-tile" :class="'rift-tile-'+tile" :aria-pressed="selected===index"
      :aria-label="props.tiles[tile]!.label+' · '+(Math.floor(index/MATCH3_SIZE)+1)+', '+(index%MATCH3_SIZE+1)"
      :disabled="disabled" @pointerdown="start($event,index)" @click="event=>{if(event.detail===0)tap(index)}">
      <img :src="artUrl(props.tiles[tile]!.art)" alt="" draggable="false">
    </button>
  </div>
</template>

<style scoped>
.rift-board {display:grid;grid-template-columns:repeat(6,minmax(44px,1fr));gap:3px;width:min(100%,312px);margin-inline:auto;touch-action:none;user-select:none}
.rift-tile {display:grid;place-items:center;min-width:44px;min-height:44px;aspect-ratio:1;padding:0;border:1px solid #7793ae66;border-radius:7px;background:#162939;position:relative}
.rift-tile[aria-pressed="true"] {outline:2px solid var(--ship-accent);outline-offset:-2px}
.rift-tile img {width:85%;height:85%;object-fit:contain;pointer-events:none}
.rift-tile-0 {background:#13334a}.rift-tile-1 {background:#40351c}.rift-tile-2 {background:#173e33}.rift-tile-3 {background:#342448}.rift-tile-4 {background:#343640}
</style>
