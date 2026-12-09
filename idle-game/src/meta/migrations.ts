import { initialSafe } from './safe'
import { err, ok, type Result, type SaveEnvelope } from '../core'
import { initialFactionChest,initialTower, legacyInitialBrain,initialProgress, initialCrew, initialSummon, initialCampaign, initialChest, type SaveStateV12, type SaveStateV13 } from './state'
import { initialNeurosync } from './neurosync'
import { initialEquipment, migrateEquipment } from './equipment'
import { initialResonanceLevel } from './resonance'
import { initialInventory } from './items'
import { baseAfkRate } from './ship'
import { economyConfig } from './economy/config'
import type { SaveState } from './state'
export const CURRENT_SCHEMA = 28
export type Migration = (data: unknown) => unknown
export type MigrationRegistry = Readonly<Record<number, Migration>>
export type MigrationError = 'FUTURE_SCHEMA' | 'INVALID_SCHEMA' | 'MISSING_MIGRATION' | 'MIGRATION_FAILED'
export const migrations: MigrationRegistry = {
  1: data => {
    if (!data || typeof data !== 'object' || !('schemaVersion' in data) || data.schemaVersion !== 1) throw new Error('Invalid v1 state')
    return { ...data, schemaVersion: 2, brain: {stroop:{difficulty:10,lastBand:null}} }
  },
  2: data => {
    if (!data || typeof data !== 'object' || !('schemaVersion' in data) || data.schemaVersion !== 2 || !('brain' in data) || !data.brain || typeof data.brain !== 'object') throw Error('Invalid v2 state')
    const brain = Object.fromEntries(Object.entries(data.brain).map(([game,progress])=>[game,{...progress,rank:1,highStreak:0}]))
    return {...data,schemaVersion:3,brain:{...legacyInitialBrain(),...brain}}
  },
  3: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==3) throw Error('Invalid v3 state')
    return {...data,schemaVersion:4,training:null,zoneCounts:{}}
  },
  4: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==4) throw Error('Invalid v4 state')
    return {...data,schemaVersion:5,...initialCrew()}
  },
  5: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==5 || !('sessionSeed' in data) || typeof data.sessionSeed!=='number') throw Error('Invalid v5 state')
    return {...data,schemaVersion:6,...initialSummon(data.sessionSeed)}
  },
  6: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==6 || !('sessionSeed' in data) || typeof data.sessionSeed!=='number') throw Error('Invalid v6 state')
    return {...data,schemaVersion:7,...initialCampaign(data.sessionSeed)}
  },
  7: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==7 || !('lastBattle' in data)) throw Error('Invalid v7 state')
    const battle=data.lastBattle
    if(battle!==null&&(!battle||typeof battle!=='object'))throw Error('Invalid v7 battle')
    return {...data,schemaVersion:8,neurosync:initialNeurosync(),lastBattle:battle===null?null:{...battle,neuroSync:1}}
  },
  8: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==8 || !('lastBattle' in data)) throw Error('Invalid v8 state')
    const battle=data.lastBattle
    if(battle!==null&&(!battle||typeof battle!=='object'))throw Error('Invalid v8 battle')
    return {...data,schemaVersion:9,lastBattle:battle===null?null:{...battle,attackMultiplier:1,startingEnergy:0}}
  },
  9: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==9 || !('lastBattle' in data)) throw Error('Invalid v9 state')
    const battle=data.lastBattle
    if(battle!==null&&(!battle||typeof battle!=='object'))throw Error('Invalid v9 battle')
    return {...data,schemaVersion:10,lastBattle:battle===null?null:{...battle,skillRules:'legacy'}}
  },
  10: data => {
    if (!data || typeof data!=='object' || !('schemaVersion' in data) || data.schemaVersion!==10) throw Error('Invalid v10 state')
    return {...data,schemaVersion:11,chest:initialChest()}
  },
  11: data => {
    if (!data || typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==11||!('sessionSeed' in data)||typeof data.sessionSeed!=='number')throw Error('Invalid v11 state')
    return {...data,schemaVersion:12,equipment:initialEquipment(data.sessionSeed),lastDailyLogin:null}
  },
  12: data => {
    if (!data || typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==12||!('equipment' in data))throw Error('Invalid v12 state')
    return {...data,schemaVersion:13,equipment:migrateEquipment((data as SaveStateV12).equipment)}
  },
  13: data => {
    if (!data || typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==13||!('heroes' in data)||!('maxReachedChapter' in data))throw Error('Invalid v13 state')
    return {...data,schemaVersion:14,resonanceLevel:initialResonanceLevel(data as SaveStateV13)}
  },
  14: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==14||!('chest' in data)||!data.chest||typeof data.chest!=='object')throw Error('Invalid v14 state')
    return {...data,schemaVersion:15,chest:{...data.chest,history:[]}}
  },
  15: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==15)throw Error('Invalid v15 state')
    return {...data,schemaVersion:16,...initialTower()}
  },
  16: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==16)throw Error('Invalid v16 state')
    return {...data,schemaVersion:17,...initialInventory()}
  },
  17: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==17)throw Error('Invalid v17 state')
    const state=data as SaveState
    return {...data,schemaVersion:18,adventClaimed:{},afkStoredHours:state.afkBank/(baseAfkRate(state,economyConfig)/24)}
  },
  18: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==18)throw Error('Invalid v18 state')
    return {...data,schemaVersion:19}
  },
  19: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==19)throw Error('Invalid v19 state')
    return {...data,schemaVersion:20,towerConsolationsToday:0,bonusBoards:{}}
  },
  20: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==20||!('summonRng' in data)||typeof data.summonRng!=='number')throw Error('Invalid v20 state')
    return {...data,schemaVersion:21,factionChest:initialFactionChest(data.summonRng)}
  },
  21: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==21)throw Error('Invalid v21 state')
    const {level,missed,...safe}=initialSafe();void level;void missed
    return {...data,schemaVersion:22,safe}
  },
  22: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==22||!('safe' in data)||!data.safe||typeof data.safe!=='object')throw Error('Invalid v22 state')
    return {...data,schemaVersion:23,safe:{...data.safe,level:economyConfig.safe.startLevel}}
  },
  23: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==23||!('safe' in data)||!data.safe||typeof data.safe!=='object')throw Error('Invalid v23 state')
    return {...data,schemaVersion:24,safe:{...data.safe,missed:false}}
  },
  24: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==24)throw Error('Invalid v24 state')
    return {...data,schemaVersion:25,cabins:{version:1,data:{}}}
  },
  25: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==25)throw Error('Invalid v25 state')
    return {...data,schemaVersion:26,rewardLog:[]}
  },
  26: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==26)throw Error('Invalid v26 state')
    return {...data,schemaVersion:27,events:{version:1,data:{}}}
  },
  27: data => {
    if(!data||typeof data!=='object'||!('schemaVersion' in data)||data.schemaVersion!==27||!('brain' in data)||!data.brain||typeof data.brain!=='object')throw Error('Invalid v27 state')
    return {...data,schemaVersion:28,brain:{navigator:initialProgress(),...data.brain}}
  },
}
// Registry key = source version, every step advances exactly one version.
export function migrateEnvelope(envelope: SaveEnvelope<unknown>, target = CURRENT_SCHEMA, registry = migrations): Result<SaveEnvelope<unknown>, MigrationError> {
  if (!Number.isInteger(envelope.schemaVersion) || envelope.schemaVersion < 1 || !Number.isInteger(target) || target < 1) return err('INVALID_SCHEMA')
  if (envelope.schemaVersion > target) return err('FUTURE_SCHEMA')
  let data = envelope.data
  try {
    for (let v = envelope.schemaVersion; v < target; v++) {
      const migrate = registry[v]
      if (!migrate) return err('MISSING_MIGRATION')
      data = migrate(data)
    }
  } catch { return err('MIGRATION_FAILED') }
  return ok({ schemaVersion: target, savedAtMs: envelope.savedAtMs, data })
}
