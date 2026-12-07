import { applyCommand, cloneState, type Command, type SaveState } from '../meta'
import { systemClock } from '../infra'
import type { SyncView } from './sync'

export const sandboxRequested = (search:string) => new URLSearchParams(search).get('sandbox')==='1'
export const sandboxAdapters = () => ({
  persist: () => {},
  sync: async () => {},
  claim: async () => {},
})
export class SandboxSync {
  private state:SaveState
  private stopped=false
  private adapters=sandboxAdapters()
  constructor(state:SaveState,private publish:(view:SyncView)=>void,private now=systemClock.nowMs) {
    this.state=cloneState(state)
    this.render()
  }
  private render() {
    if(!this.stopped)this.publish({state:cloneState(this.state),feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false})
  }
  dispatch(command:Command) {
    if(this.stopped||command.type==='CLAIM_SHTAB_DAY')return false
    const result=applyCommand(this.state,command,this.now(),undefined,undefined,true)
    if(!result.ok)return false
    this.state=result.value.state
    this.adapters.persist()
    this.render()
    return true
  }
  sync() {return this.adapters.sync()}
  claim() {return this.adapters.claim()}
  dispose() {this.stopped=true}
}
