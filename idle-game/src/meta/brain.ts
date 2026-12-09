import type { BrainGameEngine } from '../engines'
import { navigatorEngine,type NavigatorRound,type NavigatorEvent,type NavigatorStats } from '../../../idle-game-brain/src/logic'
// Assignment checks the locally defined module contract against the core contract.
const compatibleEngine:BrainGameEngine<NavigatorRound,NavigatorEvent,NavigatorStats>=navigatorEngine
export { compatibleEngine as navigatorEngine }
export type { NavigatorRound,NavigatorEvent,NavigatorStats }

export const loadNavigatorView=()=>import('../../../idle-game-brain/src/ui')
