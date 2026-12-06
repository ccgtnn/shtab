export function rankIcon(rank: number): string {
  const validRank = Number.isInteger(rank) && rank >= 1 && rank <= 5 ? rank : 1
  return `${import.meta.env.BASE_URL}art/rank-${validRank}.webp`
}
