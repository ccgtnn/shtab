import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
 root: fileURLToPath(new URL('..', import.meta.url)),
 test: {
  environment: 'jsdom',
  include: ['idle-game-events/src/**/*.test.ts'],
  clearMocks: true,
 },
})
