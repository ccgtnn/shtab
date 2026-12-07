import { expect,it } from 'vitest'
import { powerComparison } from './power-comparison'
it('uses yellow inside ±10% and a clamped relative power share',()=>{
 expect(powerComparison(90,100).color).toBe('yellow')
 expect(powerComparison(110,100).color).toBe('yellow')
 expect(powerComparison(89,100).color).toBe('red')
 expect(powerComparison(111,100).color).toBe('green')
 expect(powerComparison(100,100).share).toBe(50)
 expect(powerComparison(0,0).share).toBe(50)
})
