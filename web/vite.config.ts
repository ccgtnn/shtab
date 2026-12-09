import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { consentPage } from './consent-page'

const commit = process.env.GITHUB_SHA || process.env.CI_COMMIT_SHA || process.env.COMMIT_SHA || process.env.GIT_COMMIT
const buildVersion = commit ? commit.slice(0, 7) : new Date().toISOString()

export default defineConfig({
  define: { __BUILD_VERSION__: JSON.stringify(buildVersion) },
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/shtab/',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [vue(), tailwindcss(), consentPage(), VitePWA({
    registerType: 'prompt',
    includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
    manifest: {
      id: '/shtab/', name: 'Штаб', short_name: 'Штаб', lang: 'ru',
      description: 'Личный трекер жизни', start_url: './', scope: './',
      display: 'standalone', background_color: '#12151b', theme_color: '#12151b',
      icons: [
        { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      navigateFallback: 'index.html', cleanupOutdatedCaches: true,
      navigateFallbackDenylist: [/\/oauth\/consent(?:\/index\.html)?\/?(?:\?|$)/, /^\/shtab\/idle-game(?:\/|\?|$)/],
      // No API caching: auth responses and personal records never enter Cache Storage.
      runtimeCaching: [],
    },
  })],
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'], setupFiles: ['src/test-setup.ts'], clearMocks: true },
})
