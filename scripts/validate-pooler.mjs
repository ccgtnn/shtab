import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'

export function validatePooler(value) {
  const url = new URL(value)
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol), 'Expected a PostgreSQL connection URL')
  assert.ok(url.hostname.endsWith('.pooler.supabase.com'), 'Only the Supavisor pooler is allowed')
  assert.equal(url.port, '5432', 'Only session mode on port 5432 is allowed')
  assert.ok(['require', 'verify-full', 'verify-ca'].includes(url.searchParams.get('sslmode')), 'TLS is required')
  assert.ok(url.username && url.password, 'Database credentials are required')
  return url
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) validatePooler(process.env.SUPABASE_DB_URL)
