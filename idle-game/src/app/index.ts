import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './theme.css'

export function startApp() {
  return createApp(App).use(createPinia()).mount('#app')
}
