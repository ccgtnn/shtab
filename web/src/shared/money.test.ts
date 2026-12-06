import { expect, it } from 'vitest'
import { formatKopecks, parseKopecks } from './money'
it.each([['1234,5', '123450'], ['1234.50', '123450'], [' 12 345,67 ', '1234567'], ['12\u00a0345.67', '1234567'], ['0', '0'], ['0,01', '1'], ['92233720368547758,07', '9223372036854775807']])('parses %s exactly', (text, expected) => {
  expect(parseKopecks(text)).toBe(expected)
})
it.each(['1,234', '1.234', '-1', '1e3', '12 34', '', '92233720368547758,08'])('rejects invalid sum %s', text => {
  expect(() => parseKopecks(text)).toThrow()
})
it('formats exact kopecks with grouping and negative balance', () => {
  expect(formatKopecks('1234567')).toBe('12 345,67 ₽')
  expect(formatKopecks('-1')).toBe('−0,01 ₽')
  expect(formatKopecks('9223372036854775807')).toBe('92 233 720 368 547 758,07 ₽')
})
