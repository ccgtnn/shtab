import { err, ok, type Result, type SaveEnvelope } from '../core'
import { initialBrain } from './state'
export const CURRENT_SCHEMA = 2
export type Migration = (data: unknown) => unknown
export type MigrationRegistry = Readonly<Record<number, Migration>>
export type MigrationError = 'FUTURE_SCHEMA' | 'INVALID_SCHEMA' | 'MISSING_MIGRATION' | 'MIGRATION_FAILED'
export const migrations: MigrationRegistry = {
  1: data => {
    if (!data || typeof data !== 'object' || !('schemaVersion' in data) || data.schemaVersion !== 1) throw new Error('Invalid v1 state')
    return { ...data, schemaVersion: 2, brain: initialBrain() }
  },
}
// Registry key = source version, every step advances exactly one version.
export function migrateEnvelope(envelope: SaveEnvelope<unknown>, target = CURRENT_SCHEMA, registry = migrations): Result<SaveEnvelope<unknown>, MigrationError> {
  if (!Number.isInteger(envelope.schemaVersion) || envelope.schemaVersion < 1 || !Number.isInteger(target) || target < 1) return err('INVALID_SCHEMA')
  if (envelope.schemaVersion > target) return err('FUTURE_SCHEMA')
  let data = envelope.data
  try {
    for (let v = envelope.schemaVersion; v < target; v++) {
      const migrate = registry[v]
      if (!migrate) return err('MISSING_MIGRATION')
      data = migrate(data)
    }
  } catch { return err('MIGRATION_FAILED') }
  return ok({ schemaVersion: target, savedAtMs: envelope.savedAtMs, data })
}
