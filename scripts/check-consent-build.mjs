import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { runInNewContext } from 'node:vm'
import process from 'node:process'
import { URL, URLSearchParams } from 'node:url'

const root = new URL('../web/dist/', import.meta.url)
const html = await readFile(new URL('oauth/consent/index.html', root), 'utf8')
const index = await readFile(new URL('index.html', root), 'utf8')
const sw = await readFile(new URL('sw.js', root), 'utf8')
assert.ok(index.includes('/shtab/assets/'), 'Pages base must remain /shtab/')
assert.ok(!html.includes('__CONSENT_APP_URL__'), 'Landing function must be embedded')
assert.ok(!/<script[^>]+src=/.test(html), 'Landing must not load external scripts')
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
assert.ok(script, 'Landing must contain its redirect script')
const targets = []
runInNewContext(script, {
  URL, URLSearchParams,
  location: {
    href: 'https://example.invalid/shtab/oauth/consent/?authorization_id=fictional%2Brequest',
    replace: (url) => targets.push(url),
  },
})
assert.deepEqual(targets, ['https://example.invalid/shtab/#/oauth/consent?authorization_id=fictional%2Brequest'])
const revision = createHash('md5').update(html).digest('hex')
assert.ok(sw.includes(`url:"oauth/consent/index.html",revision:"${revision}"`), 'PWA must precache the rendered page, not the template')
assert.ok(sw.includes('denylist:[/\\/oauth\\/consent'), 'PWA navigation fallback must not swallow the consent query')
process.stdout.write('Consent Pages artifact and PWA checks passed\n')
