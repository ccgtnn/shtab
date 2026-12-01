import { expect, it } from 'vitest'
import { clock, decimal, duration, shiftIsoDate } from './dates'
it('rounds the full sleep duration before splitting hours and minutes', () => {
  expect(duration(479.6)).toBe('8 ч 0 мин')
  expect(duration(479.4)).toBe('7 ч 59 мин')
  expect(duration(null)).toBe('—')
})
it('formats times across midnight and shifts ISO dates across month boundaries', () => {
  expect(clock(1439.6)).toBe('00:00')
  expect(clock(-30)).toBe('23:30')
  expect(shiftIsoDate('2024-03-01', -1)).toBe('2024-02-29')
  expect(decimal(null)).toBe('—')
  expect(decimal(2.34)).toBe('2,3')
})
