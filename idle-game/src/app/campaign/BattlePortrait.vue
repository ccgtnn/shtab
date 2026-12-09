<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import type { CampaignUnit } from '../../core'
import { heroDefinition,bossArtId,isSummonOnly } from '../../meta'
import { artUrl } from '../ship/layout'
const props=defineProps<{unit:CampaignUnit;enemy?:boolean}>()
const fallback=ref(false)
const artId=computed(()=>bossArtId(props.unit.bossId))
watch(()=>props.unit.bossId,()=>{fallback.value=false})
</script>
<template><img :class="{'enemy-face':enemy&&(!artId||fallback),'beyond-face':isSummonOnly(unit.heroId)}" :src="artUrl(artId&&!fallback?'boss-'+artId+'-face':'hero-'+unit.heroId+'-face')" :alt="unit.bossName||heroDefinition(unit.heroId)?.name" @error="fallback=true"></template>

<style scoped>.beyond-face{object-fit:cover;object-position:50% 15%;border-radius:50%}</style>
