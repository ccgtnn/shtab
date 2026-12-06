import { expect,it } from 'vitest'
import { LocalCacheAdapter, FutureSchema, type CacheRecord } from './index'
type RecordType=CacheRecord<{value:number},string>
function decode(raw:unknown):RecordType {
  const r=raw as RecordType
  if ((r?.snapshot?.schemaVersion??0)>1) throw new FutureSchema()
  if (typeof r?.initial?.value!=='number') throw new Error('bad cache')
  return r
}
const record=(version:number):RecordType=>({snapshot:{version,schemaVersion:1,state:{value:version},claims:[]},initial:{value:0},pendingCommands:[],attempt:null})
it('corrupt JSON restores only valid backup and does not overwrite it',()=>{
  const storage=new Map<string,string>(), port={getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>{storage.set(k,v)}}
  const cache=new LocalCacheAdapter(port,'a',decode)
  cache.save(record(1));cache.save(record(2))
  const backup=storage.get(cache.backupKey)
  storage.set(cache.key,'{')
  expect(cache.load()?.snapshot.version).toBe(1)
  cache.save(record(3))
  expect(storage.get(cache.backupKey)).toBe(backup)
  expect(new LocalCacheAdapter(port,'b',decode).load()).toBeNull()
})
it('future schema blocks loading and overwriting, preserving backup',()=>{
  const storage=new Map<string,string>(),port={getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>{storage.set(k,v)}}
  const cache=new LocalCacheAdapter(port,'a',decode)
  cache.save(record(1));cache.save(record(2))
  const backup=storage.get(cache.backupKey),future={...record(3),snapshot:{...record(3).snapshot,schemaVersion:2}}
  storage.set(cache.key,JSON.stringify(future))
  expect(()=>cache.load()).toThrow(FutureSchema)
  expect(()=>cache.save(record(4))).toThrow(FutureSchema)
  expect(storage.get(cache.backupKey)).toBe(backup)
  expect(storage.get(cache.key)).toBe(JSON.stringify(future))
})
it('broken cache without backup starts empty',()=>{
  const cache=new LocalCacheAdapter({getItem:()=>'{',setItem:()=>{}},'a',decode)
  expect(cache.load()).toBeNull()
})
