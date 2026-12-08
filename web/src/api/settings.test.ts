import { expect, it, vi } from 'vitest'
import { ensureSettings,loadSleepTargets,saveSleepTargets } from './settings'
import { getClient } from './client'
vi.mock('./client', () => ({ getClient: vi.fn() }))
it('creates first-login settings without overwriting an existing user row', async () => {
  const upsert = vi.fn().mockResolvedValue({ error: null }),
    from = vi.fn().mockReturnValue({ upsert })
  vi.mocked(getClient).mockReturnValue({ from } as unknown as ReturnType<typeof getClient>)
  await ensureSettings('fictional-user')
  expect(from).toHaveBeenCalledWith('settings')
  expect(upsert).toHaveBeenCalledWith(
    { user_id: 'fictional-user' },
    { onConflict: 'user_id', ignoreDuplicates: true },
  )
})
it('does not hide failed settings initialization', async () => {
  vi.mocked(getClient).mockReturnValue({
    from: () => ({ upsert: async () => ({ error: { code: 'offline' } }) }),
  } as unknown as ReturnType<typeof getClient>)
  await expect(ensureSettings('fictional-user')).rejects.toThrow('настройки')
})

it('loads sleep targets and scopes changes to the signed-in owner',async()=>{
  const single=vi.fn().mockResolvedValue({data:{target_bedtime:'23:00:00',target_wake:'09:00:00',user_id:'owner'},error:null})
  const eq=vi.fn(),select=vi.fn(),update=vi.fn()
  eq.mockReturnValue({single,select})
  select.mockReturnValue({eq,single})
  update.mockReturnValue({eq})
  vi.mocked(getClient).mockReturnValue({from:()=>({select,update})} as unknown as ReturnType<typeof getClient>)
  expect(await loadSleepTargets('owner')).toEqual({bedtime:'23:00',wake:'09:00'})
  await saveSleepTargets('owner',{bedtime:'22:45',wake:'08:30'})
  expect(update).toHaveBeenCalledWith({target_bedtime:'22:45',target_wake:'08:30'})
  expect(eq.mock.calls).toEqual([['user_id','owner'],['user_id','owner']])
})
it('rejects invalid time and reports a failed or invisible settings write',async()=>{
  await expect(saveSleepTargets('owner',{bedtime:'24:00',wake:'09:00'})).rejects.toThrow('ЧЧ:ММ')
  const eq=vi.fn().mockReturnValue({select:()=>({single:async()=>({data:null,error:{code:'offline'}})})})
  vi.mocked(getClient).mockReturnValue({from:()=>({update:()=>({eq})})} as unknown as ReturnType<typeof getClient>)
  await expect(saveSleepTargets('owner',{bedtime:'23:00',wake:'09:00'})).rejects.toThrow('сохранить')
})
