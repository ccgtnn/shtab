const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
export const gymNumber = (value: number) => numbers.format(value)
export const dayX = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
export const dateTitle = (date: string) => date.split('-').reverse().join('.')

const pluralRules = new Intl.PluralRules('ru-RU')
export function workoutCount(exercises: number, sets: number) {
  const exerciseWords = { one: 'упражнение', few: 'упражнения', other: 'упражнений' }
  const setWords = { one: 'подход', few: 'подхода', other: 'подходов' }
  const exerciseWord = exerciseWords[pluralRules.select(exercises) as keyof typeof exerciseWords] ?? exerciseWords.other
  const setWord = setWords[pluralRules.select(sets) as keyof typeof setWords] ?? setWords.other
  return `${exercises} ${exerciseWord} · ${sets} ${setWord}`
}
