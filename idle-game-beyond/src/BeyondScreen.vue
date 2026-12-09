<script setup lang="ts">
import { ref } from 'vue'
import { beyondHeroes } from './logic'
defineProps<{artUrl:(name:string)=>string;maxReachedChapter:number}>()
defineEmits<{back:[]}>()
const failed=ref<Record<string,boolean>>({})
const actLabel=(chapter:number)=>['I','II','III','IV','V','VI','VII'][Math.floor((chapter-1)/10)]
const roles={support:'Поддержка',mage:'Маг',tank:'Танк',fighter:'Боец',shooter:'Стрелок'}
</script>
<template>
 <section class="beyond-screen">
  <header><button type="button" @click="$emit('back')" aria-label="Назад">‹</button><h1>За бортом</h1></header>
  <p>Таинства · только призыв</p>
  <article v-for="hero in beyondHeroes" :key="hero.id" :data-hero="hero.id">
   <img v-if="hero.chapter<=maxReachedChapter&&!failed[hero.id]" :src="artUrl('hero-'+hero.id)" :alt="hero.name" @error="failed[hero.id]=true">
   <div v-else class="silhouette" role="img" aria-label="Силуэт героини"></div>
   <h2>{{ hero.name }}</h2><p>{{ roles[hero.role] }} · SSR · Таинства</p>
   <template v-if="hero.chapter<=maxReachedChapter"><p>{{ hero.skillDetails?.ult }}</p><p>{{ hero.skillDetails?.passive }}</p><small>Только призыв</small></template>
   <p v-else>Появится в начале акта {{ actLabel(hero.chapter) }} · глава {{ hero.chapter }}</p>
  </article>
 </section>
</template>
<style scoped>
.beyond-screen{padding:12px 16px calc(110px + env(safe-area-inset-bottom));color:#e9f8ff;display:grid;gap:12px}.beyond-screen header{display:flex;align-items:center;gap:12px}.beyond-screen button{min-width:44px;min-height:44px;background:#172b3e;color:#9fe8ff;border:1px solid #9fe8ff;border-radius:10px;font-size:24px}.beyond-screen h1{font-size:22px}.beyond-screen h2{font-size:18px}.beyond-screen article{padding:12px;background:#101d2a;border:1px solid #9fe8ff;border-radius:14px}.beyond-screen img,.silhouette{width:100%;height:240px;object-fit:contain}.silhouette{position:relative;overflow:hidden;background:radial-gradient(ellipse,#263e50,transparent)}.silhouette::before{content:'';position:absolute;width:64px;height:64px;left:calc(50% - 32px);top:34px;border-radius:50%;background:#56717e}.silhouette::after{content:'';position:absolute;width:140px;height:135px;left:calc(50% - 70px);bottom:10px;border-radius:70px 70px 15px 15px;background:#56717e}.beyond-screen p{line-height:1.5}.beyond-screen small{color:#9fe8ff}
</style>
