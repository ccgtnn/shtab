import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'
import console from 'node:console'

const variables = ['MCP_RESOURCE_URL', 'MCP_AUTH_ISSUER', 'MCP_ALLOWED_ORIGINS',
  'MCP_SUPABASE_URL', 'MCP_SUPABASE_PUBLISHABLE_KEY', 'MCP_OWNER_USER_ID']
function validate(env) {
  for (const name of ['SUPABASE_ACCESS_TOKEN', 'SUPABASE_PROJECT_REF', ...variables]) {
    if (!env[name] || /[\r\n\0]/.test(env[name])) throw new Error(`Missing or invalid GitHub Secret: ${name}`)
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.MCP_OWNER_USER_ID)) throw new Error('Invalid MCP_OWNER_USER_ID')
  const ref = env.SUPABASE_PROJECT_REF
  if (!/^[a-z]{20}$/.test(ref)) throw new Error('Invalid SUPABASE_PROJECT_REF')
  const base = `https://${ref}.supabase.co`
  if (env.MCP_SUPABASE_URL !== base || env.MCP_AUTH_ISSUER !== `${base}/auth/v1`
    || env.MCP_RESOURCE_URL !== `${base}/functions/v1/shtab-mcp-ro`) {
    throw new Error('MCP URLs must refer to the selected Supabase project')
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.MCP_SUPABASE_PUBLISHABLE_KEY)) {
    throw new Error('MCP_SUPABASE_PUBLISHABLE_KEY must be a publishable key')
  }
  for (const origin of env.MCP_ALLOWED_ORIGINS.split(',')) {
    let parsed
    try { parsed = new URL(origin.trim()) } catch { throw new Error('Invalid MCP_ALLOWED_ORIGINS') }
    if (parsed.protocol !== 'https:' || parsed.origin !== origin.trim()) throw new Error('Invalid MCP_ALLOWED_ORIGINS')
  }
}
// No shell interpolation, credentials in arguments, CLI output, or persistent env file.
export function deployMcp(env, run = spawnSync) {
  validate(env)
  const directory = mkdtempSync(join(tmpdir(), 'shtab-mcp-deploy-'))
  try {
    const path = join(directory, '.env')
    writeFileSync(path, variables.map((name) => `${name}=${JSON.stringify(env[name])}`).join('\n') + '\n', { mode: 0o600 })
    const options = { env, stdio: 'pipe', timeout: 120_000 }
    const execute = (args, message) => {
      let result
      try { result = run('supabase', args, options) } catch { throw new Error(message) }
      if (result.status !== 0 || result.error) throw new Error(message)
    }
    execute(['secrets', 'set', '--project-ref', env.SUPABASE_PROJECT_REF, '--env-file', path, '--yes'],
      'MCP secrets update failed; deployment stopped. Check token permissions in Supabase.')
    execute(['functions', 'deploy', 'shtab-mcp-ro', '--project-ref', env.SUPABASE_PROJECT_REF,
      '--no-verify-jwt', '--use-api', '--yes'], 'MCP deployment failed; check Edge Functions permissions and configuration.')
  } finally { rmSync(directory, { recursive: true, force: true }) }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { deployMcp(process.env); console.info('MCP RO deployed; JWT verification remains inside the function.') }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
