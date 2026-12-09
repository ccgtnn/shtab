import { expect,it } from 'vitest'
import { rpcError,ClaimRejected } from './index'
it.each([
 ['23514','Invalid repetitions claim ratio'],
 ['23514','Sleep week threshold not earned'],
 ['23505','Sleep week threshold already claimed'],
 ['22023','Invalid sleep week threshold'],
])('maps %s / %s to ClaimRejected only when code and message match',(code,message)=>{
 expect(rpcError({code,message})).toBeInstanceOf(ClaimRejected)
 expect(rpcError({code:'XX000',message})).not.toBeInstanceOf(ClaimRejected)
 expect(rpcError({code,message:'Different failure'})).not.toBeInstanceOf(ClaimRejected)
 for(const other of ['23514','23505','22023'].filter(value=>value!==code))expect(rpcError({code:other,message})).not.toBeInstanceOf(ClaimRejected)
})
