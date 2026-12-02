import assert from 'node:assert/strict'
import test from 'node:test'
import { requestBackup } from './request-backup.mjs'

const requestId = 'migration-test-144-2'
const workflow = 'actions/workflows/backup.yml'
const dispatch = `${workflow}/dispatches`
const list = page => `${workflow}/runs?per_page=100&page=${page}`
const run = (id, status = 'completed', conclusion = 'success') => ({ id, status, conclusion })
const matched = { ...run(42), event: 'workflow_dispatch', head_branch: 'main', display_title: `backup / ${requestId}` }
const json = (data, headers) => globalThis.Response.json(data, { headers })
const empty = status => new globalThis.Response(null, { status })
function mock(handler) {
  let elapsed = 0
  const calls = [], logs = []
  const result = requestBackup({
    token: 'test-token', requestId,
    fetch: async (url, options) => {
      const path = url.replace('https://api.github.com/repos/ccgtnn/shtab-backups/', '')
      calls.push(path)
      if (path === dispatch) assert.deepEqual(JSON.parse(options.body), { ref: 'main', inputs: { request_id: requestId }, return_run_details: true })
      else assert.equal(options.method, 'GET')
      return handler(path)
    },
    now: () => elapsed, sleep: async delay => { elapsed += delay }, log: line => logs.push(line),
  })
  return { result, calls, logs, elapsed: () => elapsed }
}

test('uses dispatch ID directly and accepts only the exact successful run', async () => {
  const h = mock(path => path === dispatch ? json({ workflow_run_id: 42 }) : json(run(42)))
  assert.equal(await h.result, 42)
  assert.deepEqual(h.calls, [dispatch, 'actions/runs/42'])
  assert.ok(h.logs.some(line => line.includes('Verified pre-migration backup')))
})

test('finds an exact legacy request on the next unfiltered page and verifies it by ID', async () => {
  const h = mock(path => {
    if (path === dispatch) return empty(204)
    if (path === list(1)) return json({ workflow_runs: [{ ...matched, id: 100, display_title: `backup / ${requestId}-old` }] }, { link: '<https://api.github.com/next>; rel="next"' })
    if (path === list(2)) return json({ workflow_runs: [matched] })
    return json(run(42))
  })
  assert.equal(await h.result, 42)
  assert.deepEqual(h.calls, [dispatch, list(1), list(2), 'actions/runs/42'])
})

test('waits for a delayed legacy match and for the run to finish, logging every 30 seconds', async () => {
  let lists = 0, reads = 0
  const h = mock(path => {
    if (path === dispatch) return empty(204)
    if (path === list(1)) return json({ workflow_runs: ++lists === 1 ? [] : [matched] })
    if (++reads === 1) return empty(404)
    return json(reads === 2 ? run(42, 'in_progress', null) : run(42))
  })
  assert.equal(await h.result, 42)
  assert.equal(h.elapsed(), 90_000)
  assert.ok(h.logs.some(line => line.endsWith('after 0s: run not visible yet')))
  assert.ok(h.logs.some(line => line.endsWith('after 30s: API HTTP 404')))
  assert.ok(h.logs.some(line => line.endsWith('after 60s: in_progress')))
  assert.deepEqual(h.calls, [dispatch, list(1), list(1), 'actions/runs/42', 'actions/runs/42', 'actions/runs/42'])
})

test('blocks migration after 12 minutes when no matching run appears', async () => {
  const h = mock(path => path === dispatch ? empty(204) : json({ workflow_runs: [{ ...matched, event: 'schedule' }] }))
  await assert.rejects(h.result, /timed out after 12 minutes.*migration is blocked/)
  assert.equal(h.elapsed(), 12 * 60_000)
  assert.equal(h.calls.length, 25)
})

test('blocks a failed or canceled run and does not accept mismatched IDs', async () => {
  for (const conclusion of ['failure', 'cancelled']) {
    const h = mock(path => path === dispatch ? json({ workflow_run_id: 42 }) : json(run(42, 'completed', conclusion)))
    await assert.rejects(h.result, new RegExp(`backup #42 failed \\(${conclusion}\\); migration is blocked`))
  }
  const h = mock(path => path === dispatch ? json({ workflow_run_id: 42 }) : json(run(43)))
  await assert.rejects(h.result, /different run; migration is blocked/)
})

test('retries transient reads but never re-dispatches or retries authorization failures', async () => {
  let reads = 0
  const h = mock(path => path === dispatch ? json({ workflow_run_id: 42 }) : (++reads === 1 ? empty(503) : empty(401)))
  await assert.rejects(h.result, /Backup API failed \(HTTP 401\); migration is blocked/)
  assert.deepEqual(h.calls, [dispatch, 'actions/runs/42', 'actions/runs/42'])
  const lost = mock(() => { throw new Error('network error') })
  await assert.rejects(lost.result, /dispatch did not return a usable response; migration is blocked/)
  assert.deepEqual(lost.calls, [dispatch])
})
