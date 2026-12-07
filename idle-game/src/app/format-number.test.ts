import { expect,it } from 'vitest'
import { formatInteger,formatDecimal,formatSpeed } from './format-number'
it('formats display values with spaces, commas and the requested precision',()=>{
 expect(formatInteger(1966.4)).toBe('1 966')
 expect(formatInteger(1500000)).toBe('1 500 000')
 expect(formatDecimal(12.5000000001)).toBe('12,5')
 expect(formatDecimal(50)).toBe('50')
 expect(formatSpeed(1.96666)).toBe('1,97')
 expect(formatSpeed(2)).toBe('2,00')
})
