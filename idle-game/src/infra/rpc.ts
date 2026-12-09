import { z } from 'zod'
import { getGameClient, authorization } from './client'
import { profileSchema, feedSchema, claimedSchema, uint, VersionConflict, ClaimRejected, Offline, SessionChanged, type FeedAdapter, type SaveAdapter } from './contracts'
export function rpcError(error: { code?: string; message?: string }, status?: number): Error {
  if (error.code === 'P0409') return new VersionConflict()
  if (error.code === 'P0422' || error.message?.startsWith('claim_rejected:')
    || (error.code === '23505' && (error.message === 'game_claim_already_used'||error.message === 'Sleep week threshold already claimed'))
    || (error.code === '23514' && (error.message === 'Sleep week threshold not earned'||error.message === 'Invalid habits claim ratio'||error.message === 'Invalid repetitions claim ratio'||error.message === 'Ideal sleep requires bedtime and wake targets'))
    || (error.code === '22023' && (error.message === 'Invalid game claim day or key'||error.message === 'Invalid sleep week threshold'))) return new ClaimRejected()
  if (status === 401 || error.code === '42501') return new SessionChanged()
  if (status === 0 || status === 502 || status === 503 || status === 504
    || (!error.code && /fetch|network|connection|timeout/i.test(error.message ?? ''))) return new Offline()
  return new Error('Сервер не принял сохранение.')
}
export function createFeedAdapter(userId: string): FeedAdapter {
  return { async load() {
    const token = await authorization(userId)
    const { data, error, status } = await getGameClient().rpc('game_feed').setHeader('Authorization', token)
    if (error) throw rpcError(error, status)
    return feedSchema.parse(data)
  } }
}
const loadSchema = z.object({ version: uint, schema_version: uint.positive().nullable(), state: z.unknown(), claims: z.array(claimedSchema) })
export function createSaveAdapter<T,W=T>(userId: string, decode: (data: unknown, schemaVersion: number) => T): SaveAdapter<T,W> {
  return {
    async load() {
      const token = await authorization(userId)
      const { data, error, status } = await getGameClient().rpc('game_load').setHeader('Authorization', token)
      if (error) throw rpcError(error, status)
      const result = loadSchema.parse(data)
      if (result.state === null && result.version === 0 && result.schema_version === null)
        return { version: 0, schemaVersion: null, state: null, claims: result.claims }
      if (result.state == null || result.schema_version === null || result.version === 0) throw new Error('Некорректное сохранение сервера.')
      return { version: result.version, schemaVersion: result.schema_version, state: decode(result.state, result.schema_version), claims: result.claims }
    },
    async write(payload, key, eventAt) {
      const token = await authorization(userId)
      const { data, error, status } = await getGameClient().rpc('game_write', { p_payload: { ...payload }, p_idempotency_key: key, p_event_at: eventAt }).setHeader('Authorization', token)
      if (error) throw rpcError(error, status)
      return z.object({ version: uint.positive() }).parse(data).version
    },
  }
}

export async function loadGameProfile(userId:string,days=30) {
  const token=await authorization(userId)
  const {data,error,status}=await getGameClient().rpc('game_profile',{p_days:days}).setHeader('Authorization',token)
  if(error)throw rpcError(error,status)
  return profileSchema.parse(data)
}
