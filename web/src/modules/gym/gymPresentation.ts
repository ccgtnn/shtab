const numbers = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
export const gymNumber = (value: number) => numbers.format(value)
export const dayX = (date: string) => Date.parse(date + 'T00:00:00Z') / 86400000
export const dateTitle = (date: string) => date.split('-').reverse().join('.')
