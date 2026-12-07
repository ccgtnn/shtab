<script setup lang="ts">
import { computed,ref,watch } from 'vue'
import type { CampaignUnit } from '../../core'
import { heroDefinition,bossArtId } from '../../meta'
import { artUrl } from '../ship/layout'
const props=defineProps<{unit:CampaignUnit;enemy?:boolean}>()
const fallback=ref(false)
const artId=computed(()=>bossArtId(props.unit.bossId))
watch(()=>props.unit.bossId,()=>{fallback.value=false})
</script>
<template><img :class="{'enemy-face':enemy&&(!artId||fallback)}" :src="artUrl(artId&&!fallback?'boss-'+artId+'-face':'hero-'+unit.heroId+'-face')" :alt="unit.bossName||heroDefinition(unit.heroId)?.name" @error="fallback=true"></template>
