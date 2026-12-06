import { it, expect } from 'vitest'
import { draftsFor } from './drafts'
import { writeQueue } from './queue'
it('isolates drafts by user and rejects invalid or corrupt drafts', () => {
  const a = draftsFor('fictional-a'), b = draftsFor('fictional-b')
  const isString = (v: unknown): v is string => typeof v === 'string'
  a.save('form', 'Пример'); b.save('form', 42)
  expect(a.read('form', isString)).toBe('Пример'); expect(b.read('form', isString)).toBeNull()
  a.clear(); expect(a.read('form', isString)).toBeNull()
  localStorage.setItem('shtab:draft:fictional-a:form', '{invalid')
  expect(a.read('form', isString)).toBeNull()
})
it('persists queued writes, isolates users and rejects duplicate idempotency keys', async () => {
  const write = { idempotency_key: crypto.randomUUID(), user_id: 'fictional-a', module: 'example', payload: { text: 'Пример' }, queued_at: new Date().toISOString() }
  await writeQueue.enqueue(write)
  expect(await writeQueue.list('fictional-a')).toEqual([write]); expect(await writeQueue.list('fictional-b')).toEqual([])
  await expect(writeQueue.enqueue({ ...write, user_id: 'fictional-b' })).rejects.toBeTruthy()
  await writeQueue.clearUser('fictional-b'); expect(await writeQueue.list('fictional-a')).toHaveLength(1)
  await writeQueue.clearUser('fictional-a'); expect(await writeQueue.list('fictional-a')).toEqual([])
})

it('does not acknowledge another user queue entry', async()=>{const key=crypto.randomUUID();await writeQueue.enqueue({idempotency_key:key,user_id:'fictional-a',module:'example',payload:{},queued_at:new Date().toISOString()});await writeQueue.remove('fictional-b',key);expect(await writeQueue.list('fictional-a')).toHaveLength(1);await writeQueue.remove('fictional-a',key);expect(await writeQueue.list('fictional-a')).toEqual([])})

it('ignores quota failures during draft saves and removals', async () => {
  const { vi } = await import('vitest')
  const save = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
  const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError') })
  const drafts = draftsFor('fictional-quota')
  expect(() => drafts.save('form', { value: 3 })).not.toThrow()
  expect(() => drafts.remove('form')).not.toThrow()
  expect(() => drafts.clear()).not.toThrow()
  save.mockRestore(); remove.mockRestore()
})

it('quarantines only owned records and keeps them until explicit removal or logout', async () => {
  const write = { idempotency_key: crypto.randomUUID(), user_id: 'fictional-a', module: 'example', payload: { value: 4 }, queued_at: '2026-01-01' }
  await writeQueue.enqueue(write)
  await writeQueue.reject('fictional-b', write.idempotency_key, 'Rejected')
  expect(await writeQueue.list('fictional-a')).toContainEqual(write)
  await writeQueue.reject('fictional-a', write.idempotency_key, 'Rejected')
  expect(await writeQueue.list('fictional-a')).not.toContainEqual(write)
  expect(await writeQueue.failed('fictional-a')).toContainEqual({ ...write, failure: 'Rejected' })
  await writeQueue.clearUser('fictional-a')
  expect(await writeQueue.failed('fictional-a')).toEqual([])
})
