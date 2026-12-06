import { z } from 'zod'
import { getClient } from './client'
import { writeAuthorization } from './today'
const zone=z.enum(['morning','day','evening'])
const zoneState=z.enum(['done','ready','missed','upcoming'])
const schema=z.object({
  has_save:z.boolean(),
  zones:z.array(z.object({zone,state:zoneState})).length(3).refine(zones=>new Set(zones.map(z=>z.zone)).size===3),
  unclaimed_count:z.number().int().nonnegative(),
  afk_percent:z.number().min(0).max(100).nullable(),
})
export type GameStatus=z.infer<typeof schema>
type StatusTransport={rpc(name:'game_status'): {setHeader(name:string,value:string):PromiseLike<{data:unknown;error:unknown}>}}
export const gameStatusRepository={
  async load(userId:string):Promise<GameStatus>{
    const token=await writeAuthorization(userId)
    const {data,error}=await (getClient() as unknown as StatusTransport).rpc('game_status').setHeader('Authorization',token)
    if(error)throw new Error('Статус игры недоступен.')
    return schema.parse(data)
  },
}
