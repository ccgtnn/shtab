import { ref } from 'vue'
import { defineStore } from 'pinia'
export const useSettingsStore = defineStore('settings', () => {
  const theme = ref<'dark'>('dark')
  return { theme }
})
