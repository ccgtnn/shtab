import { expect,it } from 'vitest'
import { normalizeBattleSpeed } from './battle-tempo'
import { battleUnit } from './battle'
import { applyCommand,createInitialState,playerTeam,teamPower,replayCampaignBattle,prepareTowerBattle,economyConfig } from './index'
it('normalizes both teams with one factor without changing displayed stats or mutating inputs',()=>{
 const a=[battleUnit('seira',100,5,'A')],b=[battleUnit('mia',100,5,'B')]
 const original=structuredClone([a,b]),ratio=a[0]!.stats.attackSpeed/b[0]!.stats.attackSpeed
 const {teamA,teamB}=normalizeBattleSpeed(a,b)
 expect((teamA[0]!.stats.attackSpeed+teamB[0]!.stats.attackSpeed)/2).toBeCloseTo(1.2)
 expect(teamA[0]!.stats.attackSpeed/teamB[0]!.stats.attackSpeed).toBeCloseTo(ratio)
 expect([a,b]).toEqual(original)
 expect(teamA[0]!.stats.attack).toBe(a[0]!.stats.attack)
 const slow=a.map(u=>({...u,stats:{...u.stats,attackSpeed:.5}}))
 expect(normalizeBattleSpeed(slow,slow)).toEqual({teamA:slow,teamB:slow})
})
it('stores normalized new campaign/tower snapshots and replays old receipts without normalization',()=>{
 const s=createInitialState(42,0)
 for(const id of ['seira','vale','lyra','mia','nox'])s.heroes[id]={level:100,stars:5,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}}
 s.squad=['seira','vale','lyra','mia','nox'];s.maxReachedChapter=11
 const team=playerTeam(s),power=teamPower(team)
 const result=applyCommand(s,{type:'battle-resolve',chapter:1,stage:1,seed:s.campaignRng},0)
 if(!result.ok)throw Error(result.error)
 const receipt=result.value.state.lastBattle!
 const units=[...receipt.teamA,...receipt.teamB]
 expect(units.reduce((n,u)=>n+u.stats.attackSpeed,0)/units.length).toBeCloseTo(1.2)
 expect(teamPower(playerTeam(s))).toBe(power)
 expect(replayCampaignBattle(receipt).durationMs).toBe(receipt.durationMs)
 const tower=prepareTowerBattle(s,1,'2026-12-08',economyConfig)!.receipt
 const all=[...tower.teamA,...tower.teamB]
 expect(all.reduce((n,u)=>n+u.stats.attackSpeed,0)/all.length).toBeCloseTo(1.2)
 // Legacy receipt retains its raw high speed, independently of normalization config.
 const old={...receipt,teamA:team}
 expect(replayCampaignBattle(old)).toEqual(replayCampaignBattle(old,{...economyConfig,battle:{...economyConfig.battle,meanAttackSpeed:.01}}))
})
