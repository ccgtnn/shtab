// Disposable LOCAL Supabase integration test. Never point this at production.
import assert from 'node:assert/strict'
import process from 'node:process'
import console from 'node:console'
import { URL } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const url = process.env.GYM_TEST_DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
assert.equal(new URL(url).hostname, '127.0.0.1', 'Only a disposable loopback database is allowed')
const owner = randomUUID()
const exercise = '00000000-0000-4000-8000-000000000001'
function sql(query) {
  const result = spawnSync('psql', [url, '-XAt', '-v', 'ON_ERROR_STOP=1', '-c', query], { encoding: 'utf8' })
  assert.equal(result.status, 0, 'Local integration SQL failed: ' + result.stderr)
  return result.stdout.trim()
}
function client(name, weight, reps) {
  const child = spawn('psql', [url, '-XAt', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'pipe'] })
  let output = ''
  let errors = ''
  child.stdout.on('data', (data) => { output += data })
  child.stderr.on('data', (data) => { errors += data })
  child.stdin.on('error', (error) => {
    if (error.code !== 'EPIPE') throw error
  })
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('exit', (code) => resolve({ code, errors }))
  })
  child.stdin.write(`begin;
set local application_name='${name}';
set local statement_timeout='10s';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"${owner}","role":"authenticated"}',true);
select public.gym_write('2025-01-01','save_workout','{"expected_version":0,"exercises":[{"exercise_id":"${exercise}","weight_kg":${weight},"reps":${JSON.stringify(reps)}}]}','${randomUUID()}','2025-01-01 12:00Z');
select 'saved';
`)
  return { child, done, saved: () => output.includes('\nsaved\n') }
}
async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return
    await delay(50)
  }
  throw new Error('Timed out waiting for concurrent gym write')
}
let first, second
try {
  sql(`insert into auth.users(id,email) values('${owner}','gym-race@example.invalid');`)
  first = client('gym-race-first-' + owner, 40, [8, 7])
  await until(first.saved)
  second = client('gym-race-second-' + owner, 60, [10, 9, 8])
  // Observe the second connection waiting on the owner lock before releasing the first.
  await until(() => sql(`select count(*) from pg_stat_activity where application_name='gym-race-second-${owner}' and wait_event='advisory'`) === '1')
  first.child.stdin.end('commit;\n')
  assert.equal((await first.done).code, 0)
  second.child.stdin.end('commit;\n')
  const loser = await second.done
  assert.notEqual(loser.code, 0)
  assert.match(loser.errors, /Gym version conflict/)
  assert.equal(sql(`select version from public.gym_workouts where user_id='${owner}'`), '1')
  assert.equal(sql(`select weight_kg from public.gym_workout_exercises where user_id='${owner}' and deleted_at is null`), '40')
  assert.equal(sql(`select string_agg(reps::text,',' order by position) from public.gym_sets where user_id='${owner}' and deleted_at is null`), '8,7')
  assert.equal(sql(`select count(*) from public.operation_receipts where user_id='${owner}'`), '1')
  console.log('Gym concurrency: one winner, version 1, complete snapshot, losing receipt rolled back')
} finally {
  first?.child.kill()
  second?.child.kill()
  // Fixture deletion is confined to this generated test owner in a loopback test database.
  sql(`begin;
    delete from public.gym_sets where user_id='${owner}';
    delete from public.gym_workout_exercises where user_id='${owner}';
    delete from public.gym_workouts where user_id='${owner}';
    delete from public.gym_exercises where user_id='${owner}';
    delete from public.operation_receipts where user_id='${owner}';
    delete from auth.users where id='${owner}';
    commit;`)
}
