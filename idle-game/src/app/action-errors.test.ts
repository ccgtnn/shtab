import { expect,it } from 'vitest'
import { actionErrorMessage } from './action-errors'
it('translates every action error category without exposing internal codes',()=>{
 expect(actionErrorMessage('INSUFFICIENT_RESOURCES')).toBe('Не хватает ресурсов')
 for(const code of ['MAX_LEVEL','RESET_LIMIT','STARTER_USED'] as const)expect(actionErrorMessage(code)).toBe('Достигнут максимум')
 for(const code of ['INVALID_COMMAND','INVALID_DAY','INVALID_TIME','BREAKTHROUGH_REQUIRED'] as const)expect(actionErrorMessage(code)).toBe('Сейчас это недоступно')
})
