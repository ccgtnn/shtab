import { draftsFor } from '@/shared'
import type { WriteOperation } from './today.models'
import { todayRepository, type PermanentWriteError } from './today'
import { gymRepository, GymConflictError } from './gym'
import { bodyweightRepository } from './gym-bodyweight'
import { moneyRepository } from './money'

type WriteHandler = {
  execute: (op: WriteOperation) => Promise<unknown>
  settle?: (op: WriteOperation, error?: PermanentWriteError) => void
}

const todayHandler: WriteHandler = {
  execute: op => todayRepository.execute(op),
}

const gymHandler: WriteHandler = {
  execute: op => gymRepository.execute(op),
  settle(op, error) {
    const store = draftsFor(op.userId), key = `gym:${op.date}`
    const draft = store.read<Record<string, unknown>>(key, (v): v is Record<string, unknown> => !!v && typeof v === 'object')
    if (draft?.pendingId !== op.id) return
    if (error) store.save(key, { ...draft, pendingId: null, failure: error instanceof GymConflictError ? 'conflict' : 'invalid' })
    else store.remove(key)
  },
}

const handlers: Record<WriteOperation['module'], WriteHandler> = {
  'today-v1a': todayHandler,
  'tracker-v1a': todayHandler,
  'gym-v1': gymHandler,
  'gym-bodyweight': { execute: op => bodyweightRepository.execute(op) },
  'money-v4a': { execute: op => moneyRepository.execute(op) },
}

export function isWriteModule(value: unknown): value is WriteOperation['module'] {
  return typeof value === 'string' && Object.hasOwn(handlers, value)
}

export function writeHandler(module: WriteOperation['module']): WriteHandler {
  return handlers[module]
}
