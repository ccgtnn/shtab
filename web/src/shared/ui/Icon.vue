<script setup lang="ts">
defineProps<{ name: string }>()
const paths: Record<string, string> = {
  calendar: 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2ZM7 2v5m10-5v5M3 10h18',
  overview: 'M5 20v-7m7 7V5m7 15V9',
  trackers: 'M8 12l3 3 6-7M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  money: 'M4 5h15v15H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h13M15 11h6v5h-6z',
  card: 'M3 5h18v14H3zM3 9h18m-14 5h4',
  cash: 'M2 6h20v12H2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  savings: 'M4 10h16v11H4zM3 10l9-7 9 7M9 14h6',
  investment: 'M3 20h18M5 17l5-6 4 3 6-9M15 5h5v5',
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
