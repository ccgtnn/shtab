import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  define: { __BUILD_VERSION__: JSON.stringify('тест') },
  root: fileURLToPath(new URL('..', import.meta.url)),
  plugins: [vue()],
  resolve: { alias: { 'virtual:pwa-register/vue': fileURLToPath(new URL('./src/app/pwa.test-stub.ts', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    include: ['idle-game/src/**/*.test.ts', 'idle-game/tools/**/*.test.ts'],
    setupFiles: ['idle-game/src/test-setup.ts'],
    clearMocks: true,
  },
})
