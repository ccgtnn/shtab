<script setup lang="ts">
defineProps<{ name: string }>()
const paths: Record<string, string> = {
  calendar: 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2ZM7 2v5m10-5v5M3 10h18',
  overview: 'M5 20v-7m7 7V5m7 15V9',
  trackers: 'M8 12l3 3 6-7M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  money: 'M4 5h15v15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13M15 11h6v5h-6z',
  training: 'M7 5v14M3 8v8m14-11v14m4-11v8M7 12h10',
  more: 'M4 12h.1M12 12h.1M20 12h.1',
}
</script>
<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="name === 'more' ? 4 : 1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name] ?? paths.more" />
  </svg>
</template>
