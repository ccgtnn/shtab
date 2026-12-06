<script setup lang="ts">
import type { Currency } from '../../meta'
import { artUrl } from './layout'
defineProps<{currency:Currency}>()
const files:Record<Currency,string>={credits:'cur-credits',heroXp:'cur-xp',essence:'cur-essence',crystals:'cur-crystals'}
</script>
<template>
  <img class="currency-icon" :src="artUrl(files[currency])" width="24" height="24" decoding="async" alt="">
</template>
