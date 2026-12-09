import { expect,it } from 'vitest'
import { rpcError,ClaimRejected } from './index'
it.each([
 ['23514','Invalid repetitions claim ratio'],
 ['23514','Invalid habits claim ratio'],
 ['23514','Ideal sleep requires bedtime and wake targets'],
 ['23505','game_claim_already_used'],
 ['22023','Invalid game claim day or key'],
 ['23514','Sleep week threshold not earned'],
 ['23505','Sleep week threshold already claimed'],
 ['22023','Invalid sleep week threshold'],
])('maps %s / %s to ClaimRejected only when code and message match',(code,message)=>{
 expect(rpcError({code,message})).toBeInstanceOf(ClaimRejected)
 expect(rpcError({code:'XX000',message})).not.toBeInstanceOf(ClaimRejected)
 expect(rpcError({code,message:'Different failure'})).not.toBeInstanceOf(ClaimRejected)
 for(const other of ['23514','23505','22023'].filter(value=>value!==code))expect(rpcError({code:other,message})).not.toBeInstanceOf(ClaimRejected)
})

it.each([
 {code:'P0422',message:'Any future claim rejection'},
 {code:'P0422'},
 {message:'claim_rejected:new rejection detail'},
 {code:'XX000',message:'claim_rejected:renamed reason'},
])('recognizes the stable claim code or message prefix independently of wording: %j',error=>{
 expect(rpcError(error)).toBeInstanceOf(ClaimRejected)
})
it.each([
 {code:'23514',message:'Unrelated constraint'},
 {code:'XX000',message:'Other claim_rejected: detail'},
 {message:'Claim_rejected:wrong case'},
])('does not classify unrelated errors as rejected rewards: %j',error=>{
 expect(rpcError(error)).not.toBeInstanceOf(ClaimRejected)
})
