import { expect,it,vi } from 'vitest'
vi.mock('./content/trust',async original=>({...await original<typeof import('./content/trust')>(),dialogues:[]}))
import { dailyEvents } from './logic'
it('has no scheduled dialogue with an empty topic list',()=>{
 expect(dailyEvents('2026-12-09',['vale'])).toEqual([])
})
