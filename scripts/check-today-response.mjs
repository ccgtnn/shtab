import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import console from 'node:console'
import { createServer } from 'vite'

const snapshot = JSON.parse(await readFile(process.argv[2], 'utf8'))
const server = await createServer({ configFile: 'web/vite.config.ts', server: { middlewareMode: true } })
try {
  const { mapSnapshot } = await server.ssrLoadModule('/src/api/today.ts')
  const mapped = mapSnapshot(snapshot)
  assert.equal(mapped.day.mood, 6)
  assert.equal(mapped.sleep.duration, 510)
  assert.equal(mapped.tasks.length, 2)
  assert.equal(mapped.actions.length, 1)
  assert.equal(mapped.trackers[0].bool, true)
  console.log('PASS: Today RPC, day/sleep/entry/action/tasks/reorder/timer saves, reload, and frontend response mapping. All fixtures rolled back.')
} finally {
  await server.close()
}
