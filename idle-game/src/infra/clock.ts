import type { Clock } from '../core'
export const systemClock: Clock = { nowMs: () => Date.now() }
export const eventAt = (ms: number) => new Date(ms).toISOString()
export const randomKey = () => crypto.randomUUID()
export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!
