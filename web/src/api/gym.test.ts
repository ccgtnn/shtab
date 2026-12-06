import { beforeEach, expect, it, vi } from 'vitest'
import { getClient } from './client'
import { gymRepository, GymConflictError } from './gym'
import { ConnectionError, PermanentWriteError } from './today'
import type { WriteOperation } from './today.models'
vi.mock('./client', () => ({ getClient: vi.fn() }))
const rpc = vi.fn(), getSession = vi.fn(), setHeader = vi.fn()
const snapshot = { today: '2026-12-02', date: '2026-12-02', version: 0, exercises: [], catalog: [] }
const op = (): WriteOperation => ({ id: crypto.randomUUID(), userId: 'gym-user', date: '2026-12-02', eventAt: '2026-12-02T12:00:00Z', module: 'gym-v1', kind: 'save_workout', body: { expected_version: 0, exercises: [] } })
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getClient).mockReturnValue({ rpc, auth: { getSession } } as unknown as ReturnType<typeof getClient>)
  getSession.mockResolvedValue({ data: { session: { user: { id: 'gym-user' }, access_token: 'fictional-gym-token' } }, error: null })
  rpc.mockResolvedValue({ data: snapshot, error: null })
  setHeader.mockResolvedValue({ data: snapshot, error: null })
})
it('uses typed read RPCs and validates JSON responses', async () => {
  rpc.mockResolvedValueOnce({ data: { ...snapshot, exercises: [{ exercise_id: 'test', kind: 'weighted', weight_kg: 12.34, reps: [8] }] }, error: null })
  const loaded = await gymRepository.load('2026-12-01')
  expect(loaded.exercises).toEqual([{ exercise_id: 'test', weight_kg: 12.34, reps: [8] }])
  expect(rpc).toHaveBeenCalledWith('gym_snapshot', { p_date: '2026-12-01' })
  rpc.mockResolvedValue({ data: { ...snapshot, version: 'bad' }, error: null })
  await expect(gymRepository.load()).rejects.toThrow()
})
it('passes the exact fixed payload, key, date and event time and NULL for catalog', async () => {
  rpc.mockReturnValue({ setHeader })
  const write = op(); await gymRepository.execute(write)
  expect(rpc).toHaveBeenLastCalledWith('gym_write', { p_date: write.date, p_kind: write.kind, p_payload: write.body, p_idempotency_key: write.id, p_event_at: write.eventAt })
  await gymRepository.execute({ ...write, date: '', kind: 'rename_exercise' })
  expect(rpc).toHaveBeenLastCalledWith('gym_write', expect.objectContaining({ p_date: null }))
  expect(setHeader.mock.calls).toEqual([['Authorization', 'Bearer fictional-gym-token'], ['Authorization', 'Bearer fictional-gym-token']])
})
it('does not send queued records under another account', async () => {
  getSession.mockResolvedValue({ data: { session: { user: { id: 'other-user' } } }, error: null })
  await expect(gymRepository.execute(op())).rejects.toBeInstanceOf(ConnectionError)
  expect(rpc).not.toHaveBeenCalled()
})
it('distinguishes version conflict from invalid values', async () => {
  rpc.mockReturnValue({ setHeader })
  setHeader.mockResolvedValue({ data: null, error: { code: '23514', details: 'gym_version_conflict' } })
  await expect(gymRepository.execute(op())).rejects.toBeInstanceOf(GymConflictError)
  setHeader.mockResolvedValue({ data: null, error: { code: '22023' } })
  await expect(gymRepository.execute(op())).rejects.toBeInstanceOf(PermanentWriteError)
})
it('uses SQL progress and current logical month with no client date calculation', async () => {
  rpc.mockResolvedValue({ data: { from: '2026-12-01', to: '2026-12-31', workouts: 12, sets: 148, records: 4 }, error: null })
  expect(await gymRepository.summary()).toMatchObject({ workouts: 12, sets: 148, records: 4 })
  expect(rpc).toHaveBeenLastCalledWith('gym_summary', {})
  rpc.mockResolvedValue({ data: { exercise_id: 'test', unit: 'reps', from: '2026-09-02', to: '2026-12-02', points: [{ date: '2026-12-01', value: 15, is_record: true, is_personal_best: true }], personal_best: { date: '2026-12-01', value: 15 } }, error: null })
  expect(await gymRepository.progress('test')).toMatchObject({ unit: 'reps', personal_best: { value: 15 } })
  expect(rpc).toHaveBeenLastCalledWith('gym_progress', { p_exercise_id: 'test' })
})
