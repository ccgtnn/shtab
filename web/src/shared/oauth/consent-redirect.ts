// Self-contained: Vite also embeds this exact function into the static landing page.
export function consentAppUrl(href: string): string {
  const url = new URL(href)
  const base = url.pathname.replace(/\/oauth\/consent(?:\/index\.html)?\/?$/, '/')
  const ids = url.searchParams.getAll('authorization_id')
  const query = new URLSearchParams()
  if (ids.length === 1 && ids[0]) query.set('authorization_id', ids[0])
  url.pathname = base
  url.search = ''
  url.hash = '/oauth/consent' + (query.size ? `?${query.toString()}` : '')
  return url.href
}
