export interface PendingWrite { idempotency_key: string; user_id: string; module: string; payload: unknown; queued_at: string; failure?: string }
const database = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('shtab-offline', 1)
  request.onupgradeneeded = () => { request.result.createObjectStore('writes', { keyPath: 'idempotency_key' }).createIndex('user_id', 'user_id') }
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('writes', mode)
    const request = run(tx.objectStore('writes'))
    tx.oncomplete = () => { db.close(); resolve(request.result) }
    tx.onerror = () => { db.close(); reject(request.error ?? tx.error ?? new Error('IndexedDB transaction failed')) }
    tx.onabort = () => { db.close(); reject(request.error ?? tx.error ?? new Error('IndexedDB transaction failed')) }
  })
}
export const writeQueue = {
  async enqueue(write: PendingWrite): Promise<void> {
    // add, not put: reusing a key must never silently replace another user's payload.
    await transaction('readwrite', (store) => store.add(write))
  },
  async list(userId: string): Promise<PendingWrite[]> {
    return (await this.all(userId)).filter(write => write.failure === undefined)
  },
  async all(userId: string): Promise<PendingWrite[]> {
    return await transaction('readonly', (store) => store.index('user_id').getAll(userId)) as PendingWrite[]
  },
  async failed(userId: string): Promise<PendingWrite[]> {
    return (await this.all(userId)).filter(write => write.failure !== undefined)
  },
  async reject(userId: string, key: string, failure: string): Promise<void> {
    const db = await database()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('writes', 'readwrite'), store = tx.objectStore('writes')
      const request = store.get(key)
      request.onsuccess = () => {
        const write = request.result as PendingWrite | undefined
        if (write?.user_id === userId) store.put({ ...write, failure })
      }
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error) }
    })
  },
  async clearUser(userId: string): Promise<void> {
    const writes = await this.all(userId)
    for (const write of writes) await transaction('readwrite', (store) => store.delete(write.idempotency_key))
  },
  async remove(userId: string, key: string): Promise<void> {
    const db = await database()
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction('writes', 'readwrite'), store = tx.objectStore('writes')
      const request = store.get(key)
      request.onsuccess = () => { if ((request.result as PendingWrite | undefined)?.user_id === userId) store.delete(key) }
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onabort = tx.onerror = () => { db.close(); reject(tx.error) }
    })
  },
}
