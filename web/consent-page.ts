import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'
import { consentAppUrl } from './src/shared/oauth/consent-redirect'

export function renderConsentPage(template: string): string {
  if (!template.includes('__CONSENT_APP_URL__')) throw new Error('Missing consent page template')
  return template.replace('__CONSENT_APP_URL__', () => consentAppUrl.toString())
}
export function consentPage(): Plugin {
  let outDir = ''
  const source = new URL('./public/oauth/consent/index.html', import.meta.url)
  return {
    name: 'shtab-consent-landing',
    configResolved(config) { outDir = resolve(config.root, config.build.outDir) },
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = request.url?.split('?')[0] ?? ''
        if (!/\/oauth\/consent(?:\/index\.html)?\/?$/.test(path)) { next(); return }
        try {
          response.setHeader('Content-Type', 'text/html; charset=utf-8')
          response.end(renderConsentPage(await readFile(source, 'utf8')))
        } catch (error) { next(error) }
      })
    },
    async writeBundle() {
      // publicDir assets are copied unchanged; render before Workbox precaches them.
      const target = `${outDir}/oauth/consent/index.html`
      await writeFile(target, renderConsentPage(await readFile(fileURLToPath(source), 'utf8')))
    },
  }
}
