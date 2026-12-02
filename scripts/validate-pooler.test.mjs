import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import process from 'node:process'
import { validatePooler } from './validate-pooler.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const valid = 'postgresql://fictional:fictional@local.pooler.supabase.com:5432/postgres?sslmode=require'
test('import only validates when called, while both relative and absolute CLI entrypoints enforce pooler checks', () => {
  assert.doesNotThrow(() => validatePooler(valid))
  for (const file of ['scripts/validate-pooler.mjs', resolve(root, 'scripts/validate-pooler.mjs')]) {
    for (const value of [valid, 'postgresql://fictional:fictional@db.example.invalid:5432/postgres?sslmode=require', valid.replace('5432', '6543'), valid.replace('sslmode=require', 'sslmode=disable'), undefined]) {
      const result = spawnSync(process.execPath, [file], { cwd: root, env: { ...process.env, SUPABASE_DB_URL: value ?? '' }, stdio: 'pipe' })
      assert.equal(result.status === 0, value === valid)
    }
  }
})
