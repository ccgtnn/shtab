import type { CampaignProgress } from '../core'
import { economyConfig,type EconomyConfig } from './economy/config'
export const globalStage=(chapter:number,stage:number)=>(chapter-1)*20+stage
export const completedStages=(p:CampaignProgress)=>globalStage(p.chapter,p.stage)-1
export const campaignAfkMultiplier=(p:CampaignProgress,config:EconomyConfig=economyConfig)=>1+Math.min(config.campaign.afkCap,completedStages(p)*config.campaign.afkPerStage)
