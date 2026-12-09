import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
import { heroCatalog,upcomingHeroes } from './src/meta/hero-catalog'
import { actTwoLocations } from './src/meta/campaign-locations'

const root = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const base = '/shtab/idle-game/'

function gameCsp(raw: string | undefined): Plugin {
  let origin = ''
  if (raw) {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      throw new Error('VITE_SUPABASE_URL must be an HTTPS origin')
    }
    origin = url.origin
  }
  return {
    name: 'idle-game-csp',
    transformIndexHtml: { order: 'pre', handler(html) {
      return html.replace('__GAME_CONNECT_SRC__', () => origin).replace("connect-src 'self' ;", "connect-src 'self';")
    } },
  }
}

const commit = process.env.GITHUB_SHA || process.env.CI_COMMIT_SHA || process.env.COMMIT_SHA || process.env.GIT_COMMIT
const buildVersion = commit ? commit.slice(0, 7) : new Date().toISOString()

export default defineConfig(({ mode }) => {
  const env = { ...loadEnv(mode, repoRoot, 'VITE_'), ...loadEnv(mode, root, 'VITE_') }
  return {
    root, base,
    define: { __BUILD_VERSION__: JSON.stringify(buildVersion) },
    build: { outDir: fileURLToPath(new URL('../web/dist/idle-game/', import.meta.url)), emptyOutDir: true },
    plugins: [vue(), gameCsp(env.VITE_SUPABASE_URL), VitePWA({
      registerType: 'prompt', injectRegister: null,
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        id: base, scope: base, start_url: base,
        name: 'Cognitive Ship', short_name: 'Cognitive Ship', lang: 'ru',
        display: 'standalone', orientation: 'portrait',
        background_color: '#111722', theme_color: '#111722',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}'],
        globIgnores: ['**/art/event-tree.webp','**/art/hero-*-newyear.webp','**/art/hero-*-home.webp',...heroCatalog.map(hero=>'**/art/hero-'+hero.id+'.webp'),'**/art/bg-*.webp','**/art/cabin-*.webp',...upcomingHeroes.flatMap(hero=>['**/art/hero-'+hero.id+'.webp','**/art/hero-'+hero.id+'-face.webp']),...actTwoLocations.flatMap(loc=>[
          '**/art/loc-'+loc.id+'.webp','**/art/boss-'+loc.bossArtId+'.webp',
        ])],
        navigateFallback: 'index.html', cleanupOutdatedCaches: true, runtimeCaching: [],
      },
    })],
  }
})
