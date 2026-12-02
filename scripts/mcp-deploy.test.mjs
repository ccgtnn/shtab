import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { deployMcp } from './mcp-deploy.mjs'

const ref = 'abcdefghijklmnopqrst'
const url = `https://${ref}.supabase.co`
const env = { MCP_OWNER_USER_ID: '11111111-1111-4111-8111-111111111111', SUPABASE_ACCESS_TOKEN: 'fictional-deploy-token', SUPABASE_PROJECT_REF: ref,
  MCP_RESOURCE_URL: `${url}/functions/v1/shtab-mcp-ro`, MCP_AUTH_ISSUER: `${url}/auth/v1`,
  MCP_ALLOWED_ORIGINS: 'https://claude.ai', MCP_SUPABASE_URL: url,
  MCP_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fictional' }

test('validates all secrets and project URLs before either remote command', () => {
  const invalid = Object.keys(env).map((name) => ({ ...env, [name]: '' }))
  invalid.push({ ...env, MCP_OWNER_USER_ID: 'not-a-uuid' },{ ...env, MCP_RESOURCE_URL: 'https://other.example.invalid/mcp' },
    { ...env, MCP_AUTH_ISSUER: 'https://other.example.invalid/auth/v1' },
    { ...env, MCP_SUPABASE_URL: 'https://other.example.invalid' },
    { ...env, MCP_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_fictional' },
    { ...env, MCP_ALLOWED_ORIGINS: '*' }, { ...env, MCP_ALLOWED_ORIGINS: 'https://claude.ai/path' },
    { ...env, MCP_ALLOWED_ORIGINS: 'http://claude.ai' }, { ...env, MCP_ALLOWED_ORIGINS: 'https://claude.ai\nTOKEN=x' })
  for (const value of invalid) {
    let calls = 0
    assert.throws(() => deployMcp(value, () => { calls++; return { status: 0 } }))
    assert.equal(calls, 0, 'Invalid configuration must not contact Supabase')
  }
})
test('sets only MCP-prefixed function secrets privately, then deploys only RO with internal JWT verification', () => {
  const calls = []
  let path
  deployMcp(env, (command, args, options) => {
    calls.push({ command, args })
    assert.equal(options.env.SUPABASE_ACCESS_TOKEN, env.SUPABASE_ACCESS_TOKEN)
    assert.equal(options.stdio, 'pipe')
    assert.ok(!args.includes(env.SUPABASE_ACCESS_TOKEN))
    if (args[0] === 'secrets') {
      path = args[args.indexOf('--env-file') + 1]
      assert.equal(statSync(path).mode & 0o777, 0o600)
      const values = Object.fromEntries(readFileSync(path, 'utf8').trim().split('\n').map((line) => {
        const split = line.indexOf('=')
        return [line.slice(0, split), JSON.parse(line.slice(split + 1))]
      }))
      assert.deepEqual(values, Object.fromEntries(Object.entries(env).filter(([key]) => key.startsWith('MCP_'))))
      assert.ok(Object.keys(values).every((key) => !key.startsWith('SUPABASE_')))
    }
    return { status: 0 }
  })
  assert.deepEqual(calls.map((call) => [call.command, ...call.args.slice(0, 3)]), [
    ['supabase', 'secrets', 'set', '--project-ref'], ['supabase', 'functions', 'deploy', 'shtab-mcp-ro'],
  ])
  assert.ok(calls[1].args.includes('--no-verify-jwt'))
  assert.ok(calls[1].args.includes('--use-api'))
  assert.ok(calls.every((call) => call.args.includes('--yes') && call.args.includes(ref)))
  assert.equal(existsSync(path), false)
})
test('a secrets failure prevents deploy, removes temporary values and hides CLI error content', () => {
  let path, calls = 0
  assert.throws(() => deployMcp(env, (_command, args) => {
    calls++
    path = args[args.indexOf('--env-file') + 1]
    return { status: 1, stderr: 'fictional-private-error-content' }
  }), { message: 'MCP secrets update failed; deployment stopped. Check token permissions in Supabase.' })
  assert.equal(calls, 1)
  assert.equal(existsSync(path), false)
})
test('a deployment exception is sanitized and temporary values are still removed', () => {
  let path
  assert.throws(() => deployMcp(env, (_command, args) => {
    if (args[0] === 'secrets') {
      path = args[args.indexOf('--env-file') + 1]
      return { status: 0 }
    }
    throw new Error(env.SUPABASE_ACCESS_TOKEN)
  }), { message: 'MCP deployment failed; check Edge Functions permissions and configuration.' })
  assert.equal(existsSync(path), false)
})
