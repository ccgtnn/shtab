import { FutureSchema, type CacheRecord, type LocalCache } from './contracts'
export interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
export class LocalCacheAdapter<T,C,W=T> implements LocalCache<T,C,W> {
  readonly key: string
  readonly backupKey: string
  recovered = false
  constructor(private storage: StoragePort, userId: string, private decode: (raw: unknown) => CacheRecord<T,C,W>) {
    this.key = 'cs_prod_' + userId
    this.backupKey = this.key + '_backup_prev'
  }
  private parse(raw: string | null) {
    return raw === null ? null : this.decode(JSON.parse(raw))
  }
  load(): CacheRecord<T,C,W> | null {
    this.recovered = false
    try { return this.parse(this.storage.getItem(this.key)) }
    catch (error) {
      if (error instanceof FutureSchema) throw error
      this.recovered = true
      try {
        const backup = this.parse(this.storage.getItem(this.backupKey))
        // An older backup cannot establish whether its pending commands were acknowledged.
        return backup ? { ...backup, pendingCommands: [], attempt: null } : null
      } catch (cause) { if (cause instanceof FutureSchema) throw cause; return null }
    }
  }
  save(record: CacheRecord<T,C,W>) {
    const next = JSON.stringify(record)
    this.parse(next)
    const prior = this.storage.getItem(this.key)
    let valid = false
    try { valid = this.parse(prior) !== null }
    catch (error) { if (error instanceof FutureSchema) throw error }
    // Never overwrite a good backup with corrupt/future data.
    if (valid && prior !== null && prior !== next) this.storage.setItem(this.backupKey, prior)
    this.storage.setItem(this.key, next)
  }
}
