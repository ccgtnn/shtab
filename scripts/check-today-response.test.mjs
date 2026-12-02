import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertTodayResponse } from './check-today-response.mjs'

function response(numberFirst = false) {
  const habit = { name: 'Привычка А', kind: 'check', marked: true, bool: true, number: null }
  const number = { name: 'Число А', kind: 'number', marked: false, bool: null, number: null }
  return {
    day: { mood: 6 }, sleep: { duration: 510 }, tasks: [{}, {}], actions: [{}],
    trackers: numberFirst ? [number, habit] : [habit, number],
  }
}

test('accepts both UUID-dependent tracker orders, including a cleared number first', () => {
  assertTodayResponse(response())
  assertTodayResponse(response(true))
})

test('still rejects missing fixtures, lost check saves and failed number clears in either order', () => {
  for (const numberFirst of [false, true]) {
    for (const change of [
      (value) => { value.trackers = value.trackers.filter((t) => t.kind !== 'check') },
      (value) => { value.trackers = value.trackers.filter((t) => t.kind !== 'number') },
      (value) => { value.trackers.find((t) => t.kind === 'check').bool = null },
      (value) => { value.trackers.find((t) => t.kind === 'check').bool = false },
      (value) => { value.trackers.find((t) => t.kind === 'check').marked = false },
      (value) => { value.trackers.find((t) => t.kind === 'number').marked = true },
      (value) => { value.trackers.find((t) => t.kind === 'number').number = 3 },
    ]) {
      const value = response(numberFirst)
      change(value)
      assert.throws(() => assertTodayResponse(value), assert.AssertionError)
    }
  }
})
