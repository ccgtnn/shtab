import { expect, it } from 'vitest'
import { consentAppUrl } from './consent-redirect'
import { renderConsentPage } from '../../../consent-page'
import { leaveForOAuth } from './navigation'
import template from '../../../public/oauth/consent/index.html?raw'
import { runInNewContext } from 'node:vm'

it.each(['', 'shtab/', 'another/base/'])('preserves authorization_id under Pages base %s', (base) => {
  const id = 'fictional +/?&=Ж'
  const input = `https://example.invalid/${base}oauth/consent/?authorization_id=${encodeURIComponent(id)}&ignored=1`
  const result = new URL(consentAppUrl(input))
  expect(result.pathname).toBe(`/${base}`)
  expect(result.search).toBe('')
  expect(result.hash.startsWith('#/oauth/consent?')).toBe(true)
  expect(new URLSearchParams(result.hash.split('?')[1]).get('authorization_id')).toBe(id)
  expect(result.hash).not.toContain('ignored')
})
it.each(['consent', 'consent/', 'consent/index.html'])('handles static entry URL %s', (path) => {
  expect(consentAppUrl(`https://example.invalid/shtab/oauth/${path}?authorization_id=fictional`)).toBe('https://example.invalid/shtab/#/oauth/consent?authorization_id=fictional')
})
it('fails closed for missing or duplicated authorization IDs', () => {
  for (const query of ['', '?authorization_id=', '?authorization_id=a&authorization_id=b']) {
    expect(consentAppUrl(`https://example.invalid/shtab/oauth/consent/${query}`)).toBe('https://example.invalid/shtab/#/oauth/consent')
  }
})
it('embeds the tested function and executes location.replace without external scripts', () => {
  const html = renderConsentPage(template)
  expect(html).not.toContain('__CONSENT_APP_URL__')
  expect(html).not.toMatch(/<script[^>]+src=/)
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  if (!script) throw new Error('Missing landing script')
  const targets: string[] = []
  runInNewContext(script, { URL, URLSearchParams, location: { href: 'https://example.invalid/shtab/oauth/consent/?authorization_id=fictional%2Bencoded', replace: (value: string) => targets.push(value) } })
  expect(targets).toEqual(['https://example.invalid/shtab/#/oauth/consent?authorization_id=fictional%2Bencoded'])
})
it.each(['javascript:alert(1)', 'data:text/html,unsafe', 'http://example.invalid/callback', 'https://user:password@example.invalid/callback'])('refuses unsafe API redirect %s', (url) => {
  expect(() => leaveForOAuth(url)).toThrow('небезопасный')
})
