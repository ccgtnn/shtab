export interface BrainRound { rank: number; difficulty: number }
export interface BrainEvent { atMs: number }
export interface BrainResult<Stats> { q: number; passedAntiAfk: boolean; stats: Stats }
export interface BrainGameEngine<Round extends BrainRound, Event extends BrainEvent, Stats> {
  generate(seed: number, rank: number, difficulty: number): Round
  result(round: Round, events: readonly Event[]): BrainResult<Stats>
}
