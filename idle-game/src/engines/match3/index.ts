/** Pure deterministic match-3 board. Cell indices are row-major. */
export const SIZE = 6
export const TILE_COUNT = 5
export type Tile = 0 | 1 | 2 | 3 | 4
export interface Board { readonly cells: readonly Tile[]; readonly rng: number }
export interface Move { readonly from: number; readonly to: number }
export type Match3Step = { readonly kind: 'swap' | 'shuffle'; readonly cells: readonly Tile[] } | { readonly kind: 'cascade'; readonly removed: readonly number[]; readonly cells: readonly Tile[] }
export interface MoveResult { readonly steps: readonly Match3Step[]; readonly board: Board; readonly collected: readonly number[]; readonly cascades: number; readonly shuffled: boolean }
const MAX_CASCADES = 64
const MAX_ATTEMPTS = 128
function next(seed: number): number {
  return (Math.imul(seed, 1664525) + 1013904223) >>> 0
}
function draw(seed: number): Tile { return Math.floor(seed / 4294967296 * TILE_COUNT) as Tile }
export function adjacent(from: number, to: number): boolean {
  return Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= 0 && from < SIZE * SIZE && to < SIZE * SIZE &&
    Math.abs(Math.floor(from / SIZE) - Math.floor(to / SIZE)) + Math.abs(from % SIZE - to % SIZE) === 1
}
export function matches(cells: readonly Tile[]): number[] {
  const found = new Set<number>()
  for (let i = 0; i < SIZE * SIZE; i++) {
    const t = cells[i]
    if (i % SIZE < SIZE - 2 && t === cells[i+1] && t === cells[i+2]) {
      found.add(i); found.add(i+1); found.add(i+2)
    }
    if (i < SIZE * (SIZE-2) && t === cells[i+SIZE] && t === cells[i+2*SIZE]) {
      found.add(i); found.add(i+SIZE); found.add(i+2*SIZE)
    }
  }
  return [...found].sort((a,b)=>a-b)
}
function swapped(cells: readonly Tile[], from: number, to: number): Tile[] {
  const result = [...cells]
  result[from] = cells[to]!
  result[to] = cells[from]!
  return result
}
export function legalMoves(cells: readonly Tile[]): Move[] {
  const result: Move[] = []
  for (let from=0; from<SIZE*SIZE; from++) {
    for (const to of [from+1,from+SIZE]) {
      if (adjacent(from,to) && cells[from] !== cells[to] && matches(swapped(cells,from,to)).length) result.push({from,to})
    }
  }
  return result
}
export function createBoard(seed: number): Board {
  let rng = seed >>> 0
  for (let attempt=0; attempt<MAX_ATTEMPTS; attempt++) {
    const cells: Tile[] = []
    for (let i=0;i<SIZE*SIZE;i++) {
      rng = next(rng)
      const start = draw(rng)
      for (let offset=0;offset<TILE_COUNT;offset++) {
        const tile = ((start+offset)%TILE_COUNT) as Tile
        if (i%SIZE>=2 && cells[i-1]===tile && cells[i-2]===tile) continue
        if (i>=2*SIZE && cells[i-SIZE]===tile && cells[i-2*SIZE]===tile) continue
        cells.push(tile); break
      }
    }
    if (legalMoves(cells).length) return {cells,rng}
  }
  // Bounded deterministic fallback with a known legal swap (1 <-> 7).
  const cells = Array.from({length:SIZE*SIZE},(_,i)=>((Math.floor(i/SIZE)+i%SIZE)%TILE_COUNT) as Tile)
  cells[0]=0; cells[1]=1; cells[2]=0; cells[7]=0
  return {cells,rng}
}
export function playMove(board: Board, move: Move): MoveResult | null {
  if (!adjacent(move.from,move.to)) return null
  let cells = swapped(board.cells,move.from,move.to)
  let found = matches(cells)
  if (!found.length) return null
  const collected = Array<number>(TILE_COUNT).fill(0)
  const steps: Match3Step[] = [{kind:'swap',cells}]
  let rng = board.rng
  let cascades = 0
  while (found.length && cascades<MAX_CASCADES) {
    cascades++
    const removed = new Set(found)
    for (const i of found) { const tile=cells[i]!; collected[tile]=collected[tile]!+1 }
    const filled = [...cells]
    for (let col=0;col<SIZE;col++) {
      let dest=SIZE-1
      for (let row=SIZE-1;row>=0;row--) {
        const i=row*SIZE+col
        if (!removed.has(i)) filled[dest--*SIZE+col]=cells[i]!
      }
      while (dest>=0) { rng=next(rng); filled[dest--*SIZE+col]=draw(rng) }
    }
    steps.push({kind:'cascade',removed:found,cells:filled})
    cells=filled
    found=matches(cells)
  }
  const shuffled=found.length>0 || legalMoves(cells).length===0
  const nextBoard=shuffled?createBoard(rng):{cells,rng}
  if (shuffled) steps.push({kind:'shuffle',cells:nextBoard.cells})
  return {board:nextBoard,collected,cascades,shuffled,steps}
}
export interface Match3Replay { readonly board: Board; readonly collected: readonly number[]; readonly perMove: readonly (readonly number[])[] }
export function replayMoves(seed: number, moves: readonly Move[]): Match3Replay | null {
  const collected=Array<number>(TILE_COUNT).fill(0)
  const perMove: (readonly number[])[]=[]
  let board=createBoard(seed)
  for (const move of moves) {
    const result=playMove(board,move)
    if (!result) return null
    perMove.push(result.collected)
    for(let i=0;i<TILE_COUNT;i++) collected[i]=collected[i]!+result.collected[i]!
    board=result.board
  }
  return {board,collected,perMove}
}
