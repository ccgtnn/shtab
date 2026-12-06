import { expect, it } from 'vitest'
import { rankLabel, rankNames } from '../training/labels'
import { rankIcon } from './rank-icons'
it('maps all five ranks to their names and public art files', () => {
  expect(rankNames).toEqual(['Кадет', 'Пилот', 'Навигатор', 'Командор', 'Адмирал'])
  for (const [i, name] of rankNames.entries()) {
    expect(rankLabel(i + 1)).toBe(name)
    expect(rankIcon(i + 1)).toBe(`${import.meta.env.BASE_URL}art/rank-${i + 1}.webp`)
  }
  for (const rank of [0, 6, 1.5, NaN]) {
    expect(rankLabel(rank)).toBe('Кадет')
    expect(rankIcon(rank)).toBe(`${import.meta.env.BASE_URL}art/rank-1.webp`)
  }
})
