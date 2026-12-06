export interface RngStates { gacha: number; bag: number; combat: number; puzzles: number }
export function next(state: number): { value: number; nextState: number } {
  const nextState = (state + 0x6D2B79F5) >>> 0
  let t = nextState
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, nextState }
}
export function createRngStates(seed: number): RngStates {
  // Seed each independent stream from a mixed word, not adjacent positions of one stream.
  let s = seed >>> 0
  const word = () => { const n = next(s); s = n.nextState; return Math.floor(n.value * 4294967296) }
  return { gacha: word(), bag: word(), combat: word(), puzzles: word() }
}
