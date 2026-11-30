<script setup lang="ts">
import { useRoute } from 'vue-router'
import { Card, EmptyState } from '@/shared'
const route = useRoute()
</script>
<template><h1>{{ route.meta.title }}</h1><Card><EmptyState :title="String(route.meta.title)" description="Раздел появится на следующем этапе." /></Card></template>
