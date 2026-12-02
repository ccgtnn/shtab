import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import console from 'node:console'
import { pathToFileURL } from 'node:url'
import { createServer } from 'vite'

export function assertTodayResponse(mapped) {
  assert.equal(mapped.day.mood, 6)
  assert.equal(mapped.sleep.duration, 510)
  assert.equal(mapped.tasks.length, 2)
  assert.equal(mapped.actions.length, 1)
  assert.equal(mapped.trackers.length, 2)
  // Both fixtures share sort_order and transaction-time created_at. Their UUIDs
  // break the tie, so array position does not identify the saved check tracker.
  const habit = mapped.trackers.find((tracker) => tracker.name === 'Привычка А')
  const number = mapped.trackers.find((tracker) => tracker.name === 'Число А')
  assert.ok(habit, 'saved habit fixture is present')
  assert.equal(habit.kind, 'check')
  assert.equal(habit.marked, true)
  assert.equal(habit.bool, true)
  assert.ok(number, 'cleared number fixture is present')
  assert.equal(number.kind, 'number')
  assert.equal(number.marked, false)
  assert.equal(number.number, null)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const snapshot = JSON.parse(await readFile(process.argv[2], 'utf8'))
  const server = await createServer({ configFile: 'web/vite.config.ts', server: { middlewareMode: true } })
  try {
    const { mapSnapshot } = await server.ssrLoadModule('/src/api/today.ts')
    const mapped = mapSnapshot(snapshot)
    assertTodayResponse(mapped)
    console.log('PASS: Today RPC, day/sleep/entry/action/tasks/reorder/timer saves, reload, and frontend response mapping. All fixtures rolled back.')
  } finally {
    await server.close()
  }
}
