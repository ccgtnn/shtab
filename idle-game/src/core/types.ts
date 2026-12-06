export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }
export interface SaveEnvelope<T> { schemaVersion: number; savedAtMs: number; data: T }
export type GameDay = string
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error })
