<script setup lang="ts">
import { ref,watch } from 'vue'
import type { CampaignUnit } from '../../core'
import { heroDefinition } from '../../meta'
import { artUrl } from '../ship/layout'
const props=defineProps<{unit:CampaignUnit;enemy?:boolean}>()
const fallback=ref(false)
watch(()=>props.unit.bossId,()=>{fallback.value=false})
</script>
<template><img :class="{'enemy-face':enemy&&(!unit.bossId||fallback)}" :src="artUrl(unit.bossId&&!fallback?'boss-'+unit.bossId:'hero-'+unit.heroId+'-face')" :alt="unit.bossName||heroDefinition(unit.heroId)?.name" @error="fallback=true"></template>
