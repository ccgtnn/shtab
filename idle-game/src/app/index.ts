import { createApp } from 'vue'
import App from './App.vue'
import './theme.css'

export function startApp() {
  return createApp(App).mount('#app')
}
