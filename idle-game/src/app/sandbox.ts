import { actionErrorMessage } from './action-errors'
import { dayOrdinal } from '../core'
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
  private actionError:SyncView['actionError']
  private day:string|null=null
  private adapters=sandboxAdapters()
  constructor(state:SaveState,private publish:(view:SyncView)=>void,private now=systemClock.nowMs) {
    this.state=cloneState(state)
    this.render()
  }
  private render() {
    if(!this.stopped)this.publish({state:cloneState(this.state),feed:null,pending:0,busy:false,offline:false,notice:'',blocked:false,sessionLost:false,actionError:this.actionError,...(this.day?{sandboxDay:this.day}:{})})
  }
  dispatch(command:Command,bonusDay?:string) {
    if(this.stopped||command.type==='CLAIM_SHTAB_DAY')return false
    const result=applyCommand(this.state,command,this.now(),undefined,this.day??undefined,true,bonusDay)
    if(!result.ok){this.actionError={sequence:(this.actionError?.sequence??0)+1,message:actionErrorMessage(result.error)};this.render();return false}
    this.state=result.value.state
    this.adapters.persist()
    this.render()
    return true
  }
  setDay(day:string) {
    if(this.stopped||day&&!Number.isFinite(dayOrdinal(day)))return false
    this.day=day||null
    this.state.lastDailyLogin=null
    this.state.towerDay=null;this.state.towerWinsToday=0;this.state.towerConsolationsToday=0
    this.state.neurosync={day:null,bestQ:0}
    this.render()
    return true
  }
  sync() {return this.adapters.sync()}
  claim() {return this.adapters.claim()}
  dispose() {this.stopped=true}
}
