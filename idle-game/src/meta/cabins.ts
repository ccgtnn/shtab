import { cabinHeroIds } from './beyond'
export { upgradeCabins,CABINS_VERSION } from '../../../idle-game-cabins/src/logic'
export type CabinsLogic = typeof import('../../../idle-game-cabins/src/logic')

import type { SaveState } from './state'
import type { CabinsFacts,CabinsDayFacts } from '../../../idle-game-cabins/src/logic'
export { cabinsActivity } from '../../../idle-game-cabins/src/logic'
/** Bridge only: no cabin rules live in the game. */
export function cabinScreenFacts(state:SaveState,feed:{today:CabinsDayFacts;yesterday:CabinsDayFacts}|null,nowMs:number):CabinsFacts {
 return {serverDay:feed?.today.day??null,nowMs,ownedHeroes:cabinHeroIds(Object.keys(state.heroes)),today:feed?.today??null,yesterday:feed?.yesterday??null,balances:state.balances}
}

export { battleBark } from '../../../idle-game-cabins/src/logic'
export type { BattleBark,CabinsFacts } from '../../../idle-game-cabins/src/logic'
