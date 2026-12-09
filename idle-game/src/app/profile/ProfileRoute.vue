<script setup lang="ts">
import AppVersion from '../AppVersion.vue'
import ScreenHeader from '../ScreenHeader.vue'
import { shallowRef,watch,onBeforeUnmount } from 'vue'
import { useGameStore } from '../store'
import type { ProfileHistory } from '../../meta'
import ProfileView from './ProfileView.vue'
const game=useGameStore()
defineEmits<{back:[]}>()
const history=shallowRef<ProfileHistory|null>(null)
let request=0
watch([()=>game.auth,()=>game.view.offline,()=>game.view.feed,()=>game.view.pending] as const,async ([auth,offline])=>{
  const id=++request
  history.value=null
  if(auth!=='signed-in'||offline)return
  const result=await game.profile()
  if(id===request)history.value=result
},{immediate:true})
onBeforeUnmount(()=>{request++;history.value=null})
</script>
<template>
  <ProfileView v-if="game.view.state" :state="game.view.state" :history="history" @back="$emit('back')"/>
  <ScreenHeader v-else title="Когнитивный профиль" @back="$emit('back')" />
  <AppVersion />
</template>
