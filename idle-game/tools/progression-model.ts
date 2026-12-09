import { sleepWeekStart,isSummonOnly } from '../src/meta'
import { DAY_MS,gameDayKeyFallback } from '../src/core'
import type { Squad,CampaignUnit } from '../src/core'
import { applyCommand,createInitialState,economyConfig,heroDefinition,heroStats,heroLevelCost,heroBreakthroughCost,heroLevelCap,needsHeroBreakthrough,positionFor,teamPower,globalStage,enemyCount,upgradeCost,compartmentIds,trainingAttempt,trainingZone,playerTeam,enemyTeam,shipBattleBonuses,neurosyncBonus,equipmentOwner,equipmentUpgradeCost,equipmentBonus,equipmentSlots,equipmentLevelCap,equipmentRefinement,equipmentSacrifices,initialEquipment,effectiveHeroLevel,resonanceCap,resonanceUpgrade,type EconomyConfig,type SaveState,type Command,type FeedDay } from '../src/meta'

// Monday-start synthetic calendar. No real user data, no dev grants.
export const PLAYER={days:730,resetThreshold:1.02,quality:.7,workoutDays:[0,2,4],idealDays:[0,1,2,3,4],taskDays:[0,1,2,3,4,5],morningHour:8,eveningHour:20,maxAttempts:3,checkpoints:[1,7,30,90,180,365,730],safetyStage:5000}
const HOUR=3600000,START=Date.UTC(2026,0,5)
export const SEEDS=Array.from({length:20},(_,i)=>i+1)
export const TARGETS:Record<number,[number,number]>={7:[3,4],30:[9,11],90:[27,30],180:[43,47],365:[67,73],730:[91,99]}
const baseCampaign={enemyLevelLinear:.5,enemyLevelLog:0,enemyLevelLogScale:25,enemyLevelEarlyRelief:0,enemyPowerNormalization:0,endlessGrowth:1.03,endlessLateGrowth:1.03,endlessLateStart:900}
type Variant={linear?:number;log?:number;scale?:number;relief?:number;endless?:number;late?:number;boss?:number;chapterBoss?:number;cost?:number;hours?:number;afk?:number;balanced?:boolean;normalize?:number;reset?:boolean;credit?:number;xp?:number;breakHours?:number;bossSpeed?:number;reliefStages?:number}
export const variants:Record<string,Variant>={
 baseline:{linear:.5,cost:1.04,hours:1,boss:1.3,chapterBoss:1.6,endless:1.03,late:1.03,balanced:false},
 a:{log:18,scale:8,relief:.45,endless:1.0004,cost:1.08,hours:1.3,boss:1.02,chapterBoss:1.05},
 b:{log:20,scale:10,relief:.5,endless:1.0004,cost:1.08,hours:1.2,boss:1.02,chapterBoss:1.05},
 c:{log:18,scale:10,relief:.5,endless:1.0005,cost:1.09,hours:1.2,boss:1.02,chapterBoss:1.05},
 d:{log:16,scale:8,relief:.5,endless:1.0006,cost:1.09,hours:1.2,boss:1,chapterBoss:1.02},
 e:{log:20,scale:14,relief:.35,endless:1.0005,cost:1.08,hours:1.1,boss:1,chapterBoss:1.02},
 f:{log:16,scale:5,relief:.65,endless:1.00035,cost:1.075,hours:1.3,boss:1,chapterBoss:1.02},
 g:{log:16,scale:10,relief:.4,endless:1.0008,cost:1.10,hours:1.1,boss:1,chapterBoss:1.02},
 h:{log:14,scale:7,relief:.5,endless:1.001,cost:1.08,hours:1.4,boss:1,chapterBoss:1.02},
 i:{linear:.07,log:10,scale:10,relief:.3,endless:1.0001,cost:1.08,hours:1.2,boss:1,chapterBoss:1.02},
 j:{log:22,scale:10,relief:.65,endless:1.0003,cost:1.06,hours:1.2,boss:1,chapterBoss:1.02},
 k:{log:18,scale:8,relief:.55,endless:1.0006,cost:1.05,hours:1.5,boss:1,chapterBoss:1.02},
 l:{log:16,scale:8,relief:.6,endless:1.0008,cost:1.06,hours:1.5,boss:1,chapterBoss:1.02},
 m1:{log:18,scale:10,relief:0.7,endless:1.0006,cost:1.085,hours:1.3,normalize:0,reset:true,boss:1,chapterBoss:1.02},
 m2:{log:20,scale:10,relief:0.75,endless:1.0005,cost:1.08,hours:1.3,normalize:0.8,reset:true,boss:1,chapterBoss:1.02},
 m3:{log:22,scale:13,relief:0.75,endless:1.00045,cost:1.08,hours:1.3,normalize:0.8,reset:true,boss:1,chapterBoss:1.02},
 m4:{log:20,scale:8,relief:0.75,endless:1.00035,cost:1.07,hours:1.4,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 m5:{log:22,scale:12,relief:0.75,endless:1.00045,cost:1.075,hours:1.4,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 m6:{log:18,scale:8,relief:0.8,endless:1.00065,cost:1.08,hours:1.4,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 m7:{log:20,scale:10,relief:0.8,endless:1.0005,cost:1.085,hours:1.25,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 m8:{log:16,scale:5,relief:0.8,endless:1.0004,cost:1.075,hours:1.3,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 m9:{log:19,scale:7,relief:0.85,endless:1.00045,cost:1.075,hours:1.35,normalize:0,reset:true,boss:1,chapterBoss:1.02},
 m10:{log:19,scale:10,relief:0.7,endless:1.0006,cost:1.09,hours:1.2,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 m11:{log:24,scale:13,relief:0.8,endless:1.0003,cost:1.055,hours:1.45,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 m12:{log:22,scale:12,relief:0.85,endless:1.0006,cost:1.06,hours:1.45,normalize:0,reset:true,boss:1,chapterBoss:1.02},
 r1:{log:22,scale:7,relief:0.85,endless:1.00025,cost:1.07,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 r2:{log:24,scale:8,relief:0.9,endless:1.00015,cost:1.065,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 r3:{log:24,scale:8,relief:0.9,endless:1.0002,cost:1.07,hours:1.4,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 r4:{log:22,scale:8,relief:0.85,endless:1.0003,cost:1.06,hours:1.6,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 r5:{log:20,scale:6,relief:0.85,endless:1.00025,cost:1.07,hours:1.45,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 r6:{log:22,scale:7,relief:0.85,endless:1.0002,cost:1.065,hours:1.45,normalize:0,reset:false,boss:1,chapterBoss:1.02},
 r7:{log:24,scale:8,relief:0.9,endless:1.00015,cost:1.07,hours:1.35,normalize:0.5,reset:true,boss:1,chapterBoss:1.02},
 r8:{log:22,scale:7,relief:0.85,endless:1.0003,cost:1.06,hours:1.5,normalize:0.5,reset:true,boss:1,chapterBoss:1.02},
 r9:{log:20,scale:6,relief:0.9,endless:1.0005,cost:1.055,hours:1.8,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 r10:{log:21,scale:8,relief:0.85,endless:1.00035,cost:1.075,hours:1.6,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 r11:{log:23,scale:10,relief:0.85,endless:1.00025,cost:1.07,hours:1.5,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 r12:{log:20,scale:6,relief:0.9,endless:1.00025,cost:1.06,hours:1.6,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s1:{log:18,scale:8,relief:0.75,endless:1.00045,cost:1.08,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s2:{log:18,scale:8,relief:0.75,endless:1.0004,cost:1.08,hours:1.4,normalize:0.5,reset:false,boss:1,chapterBoss:1.02},
 s3:{log:20,scale:10,relief:0.8,endless:1.00035,cost:1.08,hours:1.3,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s4:{log:20,scale:10,relief:0.8,endless:1.0003,cost:1.08,hours:1.3,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 s5:{log:19,scale:9,relief:0.8,endless:1.0004,cost:1.08,hours:1.4,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 s6:{log:19,scale:9,relief:0.8,endless:1.0004,cost:1.075,hours:1.5,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 s7:{log:18,scale:8,relief:0.8,endless:1.0005,cost:1.075,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s8:{log:18,scale:8,relief:0.85,endless:1.00035,cost:1.08,hours:1.45,normalize:0,reset:false,boss:1,chapterBoss:1.02},
 s9:{log:19,scale:10,relief:0.8,endless:1.0005,cost:1.07,hours:1.5,normalize:1,reset:true,boss:1,chapterBoss:1.02},
 s10:{log:20,scale:10,relief:0.85,endless:1.0004,cost:1.07,hours:1.5,normalize:0.5,reset:true,boss:1,chapterBoss:1.02},
 s11:{log:19,scale:8,relief:0.85,endless:1.00035,cost:1.07,hours:1.5,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s12:{log:18,scale:9,relief:0.85,endless:1.00035,cost:1.08,hours:1.5,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s13:{log:20,scale:10,relief:0.8,endless:1.0003,cost:1.085,hours:1.25,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 s14:{log:19,scale:10,relief:0.8,endless:1.00035,cost:1.085,hours:1.3,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t1:{log:18,scale:9,relief:0.85,endless:1.00035,cost:1.08,hours:1.45,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t2:{log:18,scale:9,relief:0.9,endless:1.00035,cost:1.08,hours:1.5,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t3:{log:18,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t4:{log:18,scale:9,relief:0.9,endless:1.0003,cost:1.085,hours:1.45,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t5:{log:18,scale:9,relief:0.9,endless:1.0004,cost:1.075,hours:1.55,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t6:{log:18,scale:10,relief:0.85,endless:1.0004,cost:1.08,hours:1.55,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t7:{log:18,scale:9,relief:0.9,endless:1.00025,cost:1.085,hours:1.5,normalize:0.75,reset:false,boss:1,chapterBoss:1.02},
 t8:{log:18,scale:9,relief:0.85,endless:1.0004,cost:1.08,hours:1.5,normalize:0.5,reset:false,boss:1,chapterBoss:1.02},
 t9:{log:19,scale:10,relief:0.85,endless:1.00025,cost:1.08,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t10:{log:18,scale:9,relief:0.85,endless:1.0003,cost:1.085,hours:1.4,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t11:{log:18,scale:9,relief:0.85,endless:1.00035,cost:1.085,hours:1.45,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 t12:{log:18,scale:9,relief:0.85,endless:1.00045,cost:1.075,hours:1.5,normalize:1,reset:false,boss:1,chapterBoss:1.02},
 u1:{credit:0.75,xp:1.35,breakHours:12,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u2:{credit:0.7,xp:1.4,breakHours:15,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u3:{credit:0.65,xp:1.5,breakHours:15,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u4:{credit:0.8,xp:1.35,breakHours:12,log:17,scale:10,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u5:{credit:0.65,xp:1.35,breakHours:20,log:18,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u6:{credit:0.6,xp:1.45,breakHours:18,log:16,scale:8,relief:0.85,endless:1.0004,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u7:{credit:0.7,xp:1.3,breakHours:15,log:18,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u8:{credit:0.75,xp:1.5,breakHours:20,log:16,scale:8,relief:0.85,endless:1.0004,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u9:{credit:0.8,xp:1.25,breakHours:15,log:18,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u10:{credit:0.6,xp:1.4,breakHours:25,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u11:{credit:0.7,xp:1.35,breakHours:25,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 u12:{credit:0.8,xp:1.35,breakHours:25,log:17,scale:9,relief:0.85,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 v1:{credit:0.7,xp:1.4,breakHours:10,log:14,scale:9,relief:0.9,endless:1.0004,cost:1.09,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 v2:{credit:0.75,xp:1.45,breakHours:10,log:13,scale:9,relief:0.9,endless:1.0005,cost:1.1,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 v3:{credit:0.75,xp:1.45,breakHours:10,log:15,scale:12,relief:0.9,endless:1.0004,cost:1.09,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 v4:{credit:0.7,xp:1.4,breakHours:8,log:13,scale:8,relief:0.9,endless:1.0005,cost:1.09,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3},
 v5:{credit:0.8,xp:1.6,breakHours:10,log:12,scale:8,relief:0.85,endless:1.0006,cost:1.1,hours:1.4,normalize:1,boss:1.15,chapterBoss:1.3},
 v6:{credit:0.7,xp:1.5,breakHours:8,log:14,scale:14,relief:0.8,endless:1.0005,cost:1.095,hours:1.5,normalize:1,boss:1.15,chapterBoss:1.3},
 v7:{credit:0.7,xp:1.4,breakHours:8,log:15,scale:15,relief:0.9,endless:1.0004,cost:1.09,hours:1.5,normalize:1,boss:1.15,chapterBoss:1.3},
 v8:{credit:0.7,xp:1.5,breakHours:10,log:12,scale:6,relief:0.9,endless:1.0006,cost:1.1,hours:1.4,normalize:1,boss:1.15,chapterBoss:1.3},
 v9:{credit:0.75,xp:1.4,breakHours:9,log:13,scale:5,relief:0.95,endless:1.0004,cost:1.09,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3},
 v10:{credit:0.75,xp:1.45,breakHours:10,log:14,scale:9,relief:0.95,endless:1.0003,cost:1.085,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3},
 v11:{credit:0.7,xp:1.4,breakHours:8,log:13,scale:8,relief:0.9,endless:1.0006,cost:1.08,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3},
 v12:{credit:0.65,xp:1.45,breakHours:10,log:12,scale:6,relief:0.9,endless:1.0006,cost:1.09,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3},
 w1:{credit:0.65,xp:1.45,breakHours:12,log:20,scale:9,relief:0.92,endless:1.0006,cost:1.055,hours:2.5,normalize:1,boss:1.15,chapterBoss:1.3},
 w2:{credit:0.65,xp:1.45,breakHours:10,log:18,scale:8,relief:0.9,endless:1.0007,cost:1.055,hours:2.7,normalize:1,boss:1.15,chapterBoss:1.3},
 w3:{credit:0.6,xp:1.45,breakHours:9,log:18,scale:8,relief:0.9,endless:1.0008,cost:1.05,hours:3,normalize:1,boss:1.15,chapterBoss:1.3},
 w4:{credit:0.65,xp:1.45,breakHours:12,log:17,scale:8,relief:0.9,endless:1.0008,cost:1.045,hours:3.5,normalize:1,boss:1.15,chapterBoss:1.3},
 w5:{credit:0.65,xp:1.45,breakHours:12,log:17,scale:8,relief:0.95,endless:1.0005,cost:1.06,hours:2.7,normalize:1,boss:1.15,chapterBoss:1.3},
 w6:{credit:0.6,xp:1.4,breakHours:10,log:16,scale:6,relief:0.95,endless:1.0007,cost:1.04,hours:4.2,normalize:1,boss:1.15,chapterBoss:1.3},
 w7:{credit:0.6,xp:1.4,breakHours:10,log:16,scale:6,relief:0.95,endless:1.0009,cost:1.045,hours:3.6,normalize:1,boss:1.15,chapterBoss:1.3},
 w8:{credit:0.65,xp:1.45,breakHours:12,log:15,scale:5,relief:0.95,endless:1.001,cost:1.04,hours:4.2,normalize:1,boss:1.15,chapterBoss:1.3},
 w9:{credit:0.65,xp:1.45,breakHours:10,log:18,scale:10,relief:0.93,endless:1.0005,cost:1.05,hours:3.1,normalize:1,boss:1.15,chapterBoss:1.3},
 w10:{credit:0.65,xp:1.45,breakHours:10,log:15,scale:6,relief:0.93,endless:1.001,cost:1.06,hours:2.4,normalize:1,boss:1.15,chapterBoss:1.3},
 w11:{credit:0.6,xp:1.4,breakHours:12,log:14,scale:4,relief:0.95,endless:1.001,cost:1.05,hours:3.2,normalize:1,boss:1.15,chapterBoss:1.3},
 w12:{credit:0.7,xp:1.5,breakHours:10,log:17,scale:8,relief:0.95,endless:1.0008,cost:1.05,hours:3.3,normalize:1,boss:1.15,chapterBoss:1.3},
 x1:{credit:0.7,xp:1.4,breakHours:12,log:17,scale:9,relief:0.9,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x2:{credit:0.65,xp:1.45,breakHours:10,log:17,scale:9,relief:0.9,endless:1.00035,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x3:{credit:0.7,xp:1.4,breakHours:12,log:16,scale:9,relief:0.9,endless:1.00045,cost:1.08,hours:1.65,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x4:{credit:0.7,xp:1.4,breakHours:12,log:16,scale:8,relief:0.9,endless:1.00045,cost:1.08,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x5:{credit:0.65,xp:1.4,breakHours:11,log:18,scale:9,relief:0.9,endless:1.0003,cost:1.075,hours:1.5,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x6:{credit:0.7,xp:1.4,breakHours:12,log:17,scale:9,relief:0.9,endless:1.0003,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.25},
 x7:{credit:0.65,xp:1.45,breakHours:12,log:15,scale:8,relief:0.9,endless:1.0005,cost:1.08,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x8:{credit:0.7,xp:1.45,breakHours:12,log:16,scale:9,relief:0.9,endless:1.0004,cost:1.075,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.25},
 x9:{credit:0.7,xp:1.45,breakHours:12,log:16,scale:9,relief:0.95,endless:1.0004,cost:1.075,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x10:{credit:0.65,xp:1.45,breakHours:12,log:17,scale:9,relief:0.95,endless:1.0003,cost:1.07,hours:1.8,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x11:{credit:0.7,xp:1.4,breakHours:12,log:18,scale:9,relief:0.95,endless:1.00025,cost:1.07,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 x12:{credit:0.7,xp:1.45,breakHours:12,log:16,scale:9,relief:0.95,endless:1.00045,cost:1.08,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y1:{credit:0.65,xp:1.45,breakHours:12,log:17,scale:9,relief:0.95,reliefStages:80,endless:1.00035,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y2:{credit:0.65,xp:1.45,breakHours:13,log:17,scale:9,relief:0.95,reliefStages:90,endless:1.00035,cost:1.08,hours:1.55,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y3:{credit:0.7,xp:1.45,breakHours:13,log:16,scale:8,relief:0.95,reliefStages:80,endless:1.00045,cost:1.08,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y4:{credit:0.7,xp:1.45,breakHours:13,log:17,scale:10,relief:0.95,reliefStages:80,endless:1.0004,cost:1.08,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y5:{credit:0.65,xp:1.45,breakHours:14,log:18,scale:10,relief:0.95,reliefStages:90,endless:1.0003,cost:1.075,hours:1.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y6:{credit:0.65,xp:1.45,breakHours:14,log:18,scale:9,relief:0.95,reliefStages:90,endless:1.0004,cost:1.07,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y7:{credit:0.65,xp:1.45,breakHours:16,log:18,scale:10,relief:0.95,reliefStages:80,endless:1.0004,cost:1.065,hours:1.9,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y8:{credit:0.7,xp:1.45,breakHours:16,log:17,scale:8,relief:0.95,reliefStages:90,endless:1.00045,cost:1.06,hours:2,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 y9:{credit:0.65,xp:1.45,breakHours:13,log:17,scale:9,relief:0.95,reliefStages:80,endless:1.0004,cost:1.075,hours:1.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.25},
 y10:{credit:0.7,xp:1.45,breakHours:14,log:15,scale:8,relief:0.95,reliefStages:80,endless:1.00055,cost:1.08,hours:1.65,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.25},
 y11:{credit:0.7,xp:1.45,breakHours:12,log:14,scale:8,relief:0.95,reliefStages:90,endless:1.0005,cost:1.085,hours:1.65,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.5},
 y12:{credit:0.65,xp:1.45,breakHours:12,log:14,scale:8,relief:0.95,reliefStages:90,endless:1.00045,cost:1.08,hours:1.65,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:1},
 z1:{credit:0.7,xp:1.45,breakHours:22,linear:0,log:17,scale:8,relief:0.95,reliefStages:90,endless:1.00045,cost:1.06,hours:2,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z2:{credit:0.7,xp:1.45,breakHours:26,linear:0,log:17,scale:8,relief:0.95,reliefStages:90,endless:1.00045,cost:1.06,hours:2,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z3:{credit:0.65,xp:1.45,breakHours:20,linear:0.015,log:18,scale:9,relief:0.95,reliefStages:90,endless:1.00045,cost:1.05,hours:2.4,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z4:{credit:0.65,xp:1.45,breakHours:20,linear:0.02,log:18,scale:9,relief:0.98,reliefStages:100,endless:1.00035,cost:1.045,hours:2.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z5:{credit:0.65,xp:1.45,breakHours:22,linear:0.03,log:18,scale:9,relief:0.98,reliefStages:110,endless:1.0003,cost:1.04,hours:3,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z6:{credit:0.65,xp:1.45,breakHours:22,linear:0.04,log:17,scale:9,relief:0.98,reliefStages:110,endless:1.0003,cost:1.04,hours:3,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z7:{credit:0.65,xp:1.45,breakHours:20,linear:0.03,log:15,scale:9,relief:0.98,reliefStages:100,endless:1.0003,cost:1.045,hours:2.7,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:1},
 z8:{credit:0.65,xp:1.45,breakHours:22,linear:0.025,log:16,scale:9,relief:0.98,reliefStages:100,endless:1.0004,cost:1.05,hours:2.4,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0.5},
 z9:{credit:0.65,xp:1.45,breakHours:20,linear:0.04,log:17,scale:9,relief:0.98,reliefStages:100,endless:1.0003,cost:1.045,hours:2.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z10:{credit:0.65,xp:1.45,breakHours:22,linear:0.025,log:17,scale:9,relief:0.98,reliefStages:100,endless:1.0005,cost:1.045,hours:2.6,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z11:{credit:0.65,xp:1.45,breakHours:20,linear:0.025,log:18,scale:10,relief:0.95,reliefStages:100,endless:1.0004,cost:1.05,hours:2.4,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
 z12:{credit:0.65,xp:1.45,breakHours:24,linear:0,log:17,scale:8,relief:0.95,reliefStages:90,endless:1.00045,cost:1.06,hours:2,normalize:1,boss:1.15,chapterBoss:1.3,bossSpeed:0},
}
export const LATE_VARIANTS:Record<string,number>={gear:0.0004,late06:0.0006,late08:0.0008,late10:0.001,late13:0.0013,late16:0.0016,late20:0.002}
export const GEAR_CURVES:Record<string,readonly [number,number,number,number,number,number]> = {"a1":[20,110,540,0.015,15,0.00025],"a2":[20,110,540,0.01,12,0.0002],"a3":[21,115,540,0.01,10,0.0002],"a4":[21,115,540,0.005,10,0.0002],"a5":[22,120,540,0.005,8,0.00015],"a6":[21,120,580,0.005,8,0.0002],"a7":[20.5,115,560,0.01,12,0.00015],"a8":[21,120,560,0,8,0.0002],"a9":[21,115,540,0.01,12,0.0001],"a10":[22,125,540,0,8,0.0001],"a11":[20,115,540,0.005,10,0.00025],"a12":[21,115,560,0.015,15,0.0001]}
export const MID_CURVES:Record<string,readonly [number,number,number,number,number,number,number,number]> = {"b1":[20,110,540,0.008,12,0.00065,900,0.00012],"b2":[20,110,540,0.005,10,0.00075,850,0.00009],"b3":[21,115,540,0.006,10,0.00065,900,0.00009],"b4":[21,115,540,0.005,8,0.00075,850,0.00007],"b5":[21,115,540,0.003,8,0.0008,850,0.00005],"b6":[20,115,540,0.004,10,0.0008,900,0.00004],"b7":[20,110,560,0.008,15,0.00065,800,0.00008],"b8":[21,120,580,0.008,12,0.0006,850,0.00008],"b9":[22,120,540,0.005,10,0.0006,850,0.00008],"b10":[20,110,540,0,5,0.00075,900,0.00008],"b11":[21,115,540,0,5,0.0007,900,0.00005],"b12":[21,115,540,0.01,12,0.0006,850,0.00005],"c1":[22,125,600,0.012,12,0.00065,850,0.00025],"c2":[22,125,600,0.01,12,0.0007,900,0.00025],"c3":[21,120,580,0.012,12,0.0008,850,0.00025],"c4":[22,130,580,0.008,10,0.0007,850,0.0003],"c5":[23,135,600,0.008,10,0.00065,850,0.00025],"c6":[21,120,580,0.015,12,0.00075,900,0.0002],"c7":[22,125,600,0.01,10,0.0007,800,0.0002],"c8":[23,130,580,0.01,12,0.0006,850,0.00025]}
export function scenario(name:string):EconomyConfig{
 if(name==='current'||name==='tower'||name==='pre-tower')return economyConfig
 const oldCampaign={...economyConfig.campaign,endlessMidGrowth:undefined}
 if(name==='no-gear'||name==='login-only')return {...economyConfig,campaign:{...oldCampaign,enemyLevelLinear:.025,enemyLevelLog:18,enemyLevelReliefStages:100,enemyLevelLateStart:1000000000,enemyLevelLateLinear:.025,enemyLevelLateLog:18,endlessLateStart:900,endlessGrowth:1.0004,endlessLateGrowth:1.0004}}
 if(Object.hasOwn(MID_CURVES,name)){
  const [log,relief,pivot,linear,lateLog,first,mid,exponent]=MID_CURVES[name]!
  return {...economyConfig,campaign:{...oldCampaign,enemyLevelLinear:.025,enemyLevelLog:log,enemyLevelReliefStages:relief,enemyLevelLateStart:pivot,enemyLevelLateLinear:linear,enemyLevelLateLog:lateLog,endlessLateStart:mid,endlessGrowth:1+first,endlessLateGrowth:1+exponent}}
 }
 if(Object.hasOwn(GEAR_CURVES,name)){
  const [log,relief,pivot,linear,lateLog,exponent]=GEAR_CURVES[name]!
  return {...economyConfig,campaign:{...oldCampaign,enemyLevelLinear:.025,enemyLevelLog:log,enemyLevelReliefStages:relief,enemyLevelLateStart:pivot,enemyLevelLateLinear:linear,enemyLevelLateLog:lateLog,endlessLateStart:pivot,endlessGrowth:1.0004,endlessLateGrowth:1+exponent}}
 }
 if(Object.hasOwn(LATE_VARIANTS,name)){const before=scenario('no-gear');return {...before,campaign:{...before.campaign,endlessGrowth:1.0004,endlessLateStart:540,endlessLateGrowth:1+LATE_VARIANTS[name]!}}}
 const v=variants[name]
 if(!v)throw Error('Unknown variant '+name)
 return {...economyConfig,summon:{...economyConfig.summon,starterBalanced:v.balanced??true},heroes:{...economyConfig.heroes,costGrowth:v.cost??1.04,levelHours:v.hours??1,levelCreditsFactor:v.credit??1,levelXpFactor:v.xp??1,breakthroughHours:v.breakHours??5},campaign:{...oldCampaign,...baseCampaign,enemyLevelLinear:v.linear??0,enemyLevelLog:v.log??0,enemyLevelLateStart:1000000000,enemyLevelLateLinear:v.linear??0,enemyLevelLateLog:v.log??0,enemyLevelLogScale:v.scale??25,enemyLevelEarlyRelief:v.relief??0,enemyLevelReliefStages:v.reliefStages??60,enemyPowerNormalization:v.normalize??0,endlessGrowth:v.endless??1.0005,endlessLateGrowth:v.late??v.endless??1.0005,bossSpeedExponent:v.bossSpeed??1,stageBossScale:v.boss??1,chapterBossScale:v.chapterBoss??1.02,afkPerStage:v.afk??economyConfig.campaign.afkPerStage}}
}
export function waveConfig(base:EconomyConfig,day:number,enabled:boolean):EconomyConfig{
 const waves=enabled?Math.floor((day-1)/90):0
 if(!waves)return base
 const catalog=[...base.heroes.catalog],statFactors={...base.heroes.statFactors}
 const factions=[...new Set(base.heroes.catalog.filter(h=>!isSummonOnly(h.id)).map(h=>h.faction))]
 for(let wave=1;wave<=waves;wave++)for(const faction of factions)for(const rarity of ['SR','SSR'] as const){
   const pool=base.heroes.catalog.filter(h=>h.faction===faction&&h.rarity===rarity)
   const original=pool[(wave-1)%pool.length]!
   const id='wave-'+wave+'-'+original.id
   catalog.push({...original,id,name:original.name+' ('+wave+')'})
   if(statFactors[original.id])statFactors[id]=statFactors[original.id]!
 }
 return {...base,heroes:{...base.heroes,catalog,statFactors},campaign:{...base.campaign,enemyCatalogIds:base.campaign.enemyCatalogIds??base.heroes.catalog.map(h=>h.id)}}
}
const raw=(u:CampaignUnit)=>u.stats.hp/10+u.stats.attack*2+u.stats.defense*1.5
function unit(id:string,level:number,stars:number,config:EconomyConfig):CampaignUnit{
  const def=heroDefinition(id,config)!
  return {id,heroId:id,position:positionFor(def),level,stars,scale:1,stats:heroStats(def,{level,stars,breakthroughs:[],invested:{credits:0,heroXp:0,essence:0}},config)}
}
type Candidate=CampaignUnit&{faction:string}
function byPower(a:CampaignUnit,b:CampaignUnit){return raw(b)-raw(a)||a.heroId.localeCompare(b.heroId)}
// Exact maximum of teamPower among legal row counts. For each faction and
// count in each row, the highest raw-power subset is optimal for that count.
// Enumerating these candidates covers the optimal squad's largest faction.
export function bestSquad(state:SaveState,config:EconomyConfig):Squad{
  const all:Candidate[]=Object.entries(state.heroes).map(([id,h])=>({...unit(id,Math.max(h.level,state.resonanceLevel??1),h.stars,config),faction:heroDefinition(id,config)!.faction})).sort(byPower)
  const front=all.filter(u=>u.position==='front'),back=all.filter(u=>u.position==='back')
  const nf=Math.min(2,front.length),nb=Math.min(3,back.length)
  let best:Candidate[]=[...front.slice(0,nf),...back.slice(0,nb)],power=teamPower(best,config)
  for(const faction of new Set(all.map(u=>u.faction))){
    const a=front.filter(u=>u.faction===faction),b=front.filter(u=>u.faction!==faction)
    const c=back.filter(u=>u.faction===faction),d=back.filter(u=>u.faction!==faction)
    for(let i=0;i<=nf;i++)for(let j=0;j<=nb;j++){
      if(a.length<i||b.length<nf-i||c.length<j||d.length<nb-j)continue
      const list=[...a.slice(0,i),...b.slice(0,nf-i),...c.slice(0,j),...d.slice(0,nb-j)]
      const score=teamPower(list,config)
      if(score>power){power=score;best=list}
    }
  }
  const f=best.filter(u=>u.position==='front').sort(byPower).map(u=>u.heroId)
  const b=best.filter(u=>u.position==='back').sort(byPower).map(u=>u.heroId)
  return [f[0]??null,f[1]??null,b[0]??null,b[1]??null,b[2]??null]
}
type Wallet=Record<'credits'|'heroXp'|'essence',number>
const walletKeys=['credits','heroXp','essence'] as const
const emptyWallet=():Wallet=>({credits:0,heroXp:0,essence:0})
export interface Row {day:number;chapter:number;stage:number;level:number;stars:number;crystals:number;summons:number;ssr:number;chests:number;attempts:number;maxWall:number;caps:number;credits:number;heroXp:number;essence:number;power:number;enemyPower:number;catalog:number;owned:number;ownedStars:number;newPulls:number;starPulls:number;shardPulls:number;reserveDays:Record<keyof Wallet,number|null>;spent30:Wallet;blockedDays:Wallet;equipXp:number;gearPower:number;gearBonus:number;legendary:number;mythic:number;equippedLegendary:number;equippedMythic:number;gearCount:number;gearLevel:number;gearDrops:number;gearSalvaged:number;gearCreditSpend:number;loginCrystals:number;resonance:number;resonanceCap:number;resonancePower:number;resonanceSpend:Wallet;mythicTiers:number[];equippedMythicTiers:number[]}
type Cause='cap'|'resources'|'power'|'roster'
interface Wall {chapter:number;stage:number;from:number;to:number;days:number;open:boolean;causes:Record<Cause,number>;cause:Cause;resources:Record<'credits'|'heroXp'|'essence',number>}
export function runProgression(variant='current',seed=42,days=PLAYER.days,waves=true,features?:'full'|'none'|'login',settings=scenario(variant),towerHours:number|undefined=(variant==='current'||variant==='tower')?economyConfig.tower.towerEssenceHours:undefined){
  const mode=features??(variant==='current'||variant==='tower'||variant==='pre-tower'||(Object.hasOwn(LATE_VARIANTS,variant)||Object.hasOwn(GEAR_CURVES,variant)||Object.hasOwn(MID_CURVES,variant))?'full':variant==='login-only'?'login':'none')
  const gearEnabled=mode==='full',loginEnabled=mode!=='none'
  const configured={...settings,tower:{...settings.tower,...(towerHours===undefined?{}:{towerEssenceHours:towerHours})}}
  const base=gearEnabled?configured:{...configured,resonance:{...configured.resonance,chapter:Infinity}}
  let config=base
  const started=Date.now()
  let state=createInitialState(seed,START),now=START,day=gameDayKeyFallback(now),sleepStreak=0,sleepWeek=0,lastSleepWeek="",summons=0,chests=0,crystals=0,battles=0,maxWall=0
  const checkpoints:Row[]=[],walls:Wall[]=[]
  const dailySpend:Wallet[]=[],blockedDays=emptyWallet(),resonanceSpend=emptyWallet()
  let spentToday=emptyWallet()
  let newPulls=0,starPulls=0,shardPulls=0,earlyMaxWall=0,gearDirty=true,gearSalvaged=0,gearCreditSpend=0,loginCrystals=0,lateMaxWall=0
  let stalled:{chapter:number;stage:number;from:number;causes:Record<Cause,number>;resources:Record<'credits'|'heroXp'|'essence',number>}|null=null,firstChapterDay:number|null=null
  const step=(cmd:Command,required=true)=>{
    const result=applyCommand(state,cmd,now,config,day)
    if(!result.ok){if(required)throw Error(JSON.stringify({cmd,error:result.error,day}));return false}
    if(result.value.reward.crystals>0)crystals+=result.value.state.balances.crystals-state.balances.crystals
    for(const key of walletKeys){const spent=state.balances[key]-result.value.state.balances[key];if(spent>0){spentToday[key]+=spent;if(cmd.type==='resonance-upgrade')resonanceSpend[key]+=spent}}
    if(result.value.state.equipment.serial!==state.equipment.serial)gearDirty=true
    if(cmd.type==='dismantle')gearSalvaged+=cmd.ids.length
    if(cmd.type==='upgrade-equipment')gearCreditSpend+=state.balances.credits-result.value.state.balances.credits
    if(cmd.type==='daily-login')loginCrystals+=result.value.reward.crystals
    state=result.value.state
    if(['summon-1','summon-free','summon-starter'].includes(cmd.type))for(const pull of state.lastSummon){if(pull.kind==='new')newPulls++;else if(pull.kind==='star')starPulls++;else shardPulls++}
    return true
  }
  const ssr=()=>config.heroes.catalog.filter(h=>h.rarity==='SSR'&&!isSummonOnly(h.id)).map(h=>unit(h.id,1,1,config)).sort(byPower)
  function wishCandidates(){
    const counts:Record<string,number>={}
    for(const id of state.squad){if(!id)continue;const faction=heroDefinition(id,config)!.faction;counts[faction]=(counts[faction]??0)+1}
    return ssr().filter(u=>(state.heroes[u.heroId]?.stars??0)<config.heroes.rarityCap.SSR)
      .sort((a,b)=>(counts[heroDefinition(b.heroId,config)!.faction]??0)-(counts[heroDefinition(a.heroId,config)!.faction]??0)||byPower(a,b))
  }
  function wishlist(){
    const ids=wishCandidates().slice(0,config.summon.wishlistLimit).map(u=>u.heroId)
    if(ids.length!==state.wishlist.length||ids.some((id,i)=>id!==state.wishlist[i]))step({type:'wishlist-set',ids})
  }
  wishlist()
  step({type:'summon-starter'});summons+=config.summon.batchSize
  function selectSquad(){
    const slots=bestSquad(state,config)
    if(slots.some((id,i)=>id!==state.squad[i])){step({type:'squad-set',slots});gearDirty=true}
  }
  function reinvest(){
    if(!(variant==='current'?false:variants[variant]?.reset)||state.lastHeroResetDay===day)return
    const team=playerTeam(state,config),originalPower=teamPower(team,config)
    const reserve=Object.entries(state.heroes).filter(([id])=>!state.squad.includes(id))
    let best:{from:string;to:string;level:number;power:number}|undefined
    for(const old of team){
      if(old.level<=1)continue
      for(const [id,h] of reserve){
        const candidate=unit(id,Math.max(h.level,Math.min(old.level,heroLevelCap(h,config))),h.stars,config)
        if(candidate.position!==old.position)continue
        const power=teamPower(team.map(u=>u.heroId===old.heroId?candidate:u),config)
        if(power>originalPower*PLAYER.resetThreshold&&(!best||power>best.power))best={from:old.heroId,to:id,level:Math.max(h.level,Math.min(old.level,heroLevelCap(h,config))),power}
      }
    }
    if(!best)return
    // Real reset refund, then buy real levels on the replacement in a trial.
    // Adopt the trial only if the actual legal best squad is stronger.
    let trial=state
    const execute=(cmd:Command)=>{const r=applyCommand(trial,cmd,now,config,day);if(!r.ok)return false;trial=r.value.state;return true}
    if(!execute({type:'hero-reset',id:best.from}))return
    while(trial.heroes[best.to]!.level<best.level){
      const h=trial.heroes[best.to]!
      if(!execute({type:needsHeroBreakthrough(h,config)?'hero-breakthrough':'hero-level-up',id:best.to}))break
    }
    if(!execute({type:'squad-set',slots:bestSquad(trial,config)}))return
    if(teamPower(playerTeam(trial,config),config)>originalPower*PLAYER.resetThreshold)state=trial
  }
  // The active team picks its best gear. Bank at most four free mythics
  // per slot for refinement, preserving the cheapest sacrifices first.
  function prepareGear(){
    if(!gearEnabled||!gearDirty)return
    gearDirty=false
    step({type:'equip-best-squad'})
    const unequipped=state.equipment.items.filter(i=>!equipmentOwner(state,i.id))
    const stock=new Set(equipmentSlots.flatMap(slot=>unequipped
      .filter(i=>i.slot===slot&&i.rarity==='mythic')
      .sort((a,b)=>a.investedXp-b.investedXp||a.id.localeCompare(b.id)).slice(0,4).map(i=>i.id)))
    const ids=unequipped.filter(i=>!stock.has(i.id)).map(i=>i.id)
    if(ids.length)step({type:'dismantle',ids})
  }
  function activeEquipment(){
    return state.equipment.items.flatMap(item=>{
      const owner=equipmentOwner(state,item.id)
      return owner&&state.squad.includes(owner)?[{item,owner}]:[]
    })
  }
  function upgradeGear(){
    if(!gearEnabled)return
    let upgraded=false
    for(;;){
      const assignments=activeEquipment()
      const refinements=assignments.flatMap(({item})=>{
        if(item.level!==equipmentLevelCap(item,config))return []
        const next=equipmentRefinement(state,item,config)
        if(!next||next.needsOwner)return []
        const sacrifice=equipmentSacrifices(state,item)
          .sort((a,b)=>a.investedXp-b.investedXp||a.id.localeCompare(b.id))[0]
        return sacrifice?[{item,next,sacrifice}]:[]
      }).sort((a,b)=>a.next.equipXp-b.next.equipXp||a.item.id.localeCompare(b.item.id))
      const refinement=refinements[0]
      if(refinement){
        if(state.equipment.equipXp<refinement.next.equipXp)break
        step({type:'refine-equipment',itemId:refinement.item.id,sacrificeId:refinement.sacrifice.id,targetTier:refinement.next.tier})
        upgraded=true
        continue
      }
      const candidates=assignments.flatMap(({item,owner})=>{
        const cost=equipmentUpgradeCost(item,config)
        if(!cost||cost.equipXp>state.equipment.equipXp||cost.credits>state.balances.credits)return []
        const def=heroDefinition(owner,config)!,stats=heroStats(def,{...state.heroes[owner]!,level:effectiveHeroLevel(state,owner)},config)
        const weight=item.slot==='weapon'?2*stats.attack:item.slot==='armor'?1.5*stats.defense:item.slot==='shield'?stats.hp/10:2*stats.attack
        const gain=weight*(equipmentBonus({...item,level:item.level+1},def.faction,config)-equipmentBonus(item,def.faction,config))
        return [{item,cost,score:gain/cost.equipXp}]
      }).sort((a,b)=>b.score-a.score||a.cost.credits-b.cost.credits||a.item.id.localeCompare(b.item.id))
      if(!candidates.length)break
      step({type:'upgrade-equipment',itemId:candidates[0]!.item.id});upgraded=true
    }
    if(upgraded){gearDirty=true;prepareGear()}
  }
  function spend(){
    let changed=false
    wishlist()
    while(state.freeSummons>0){step({type:'summon-free'});summons++;changed=true;wishlist()}
    while(state.balances.crystals>=config.summon.singleCost){step({type:'summon-1'});summons++;changed=true}
    while(state.chest.points>=config.chest.threshold){
      const eligible=wishCandidates()[0]
      if(!eligible)break
      step({type:'claim-chest',heroId:eligible.heroId});chests++;changed=true;wishlist()
    }
    if(changed||!state.squad.some(Boolean))selectSquad()
    reinvest()
    prepareGear()
    // Round-robin lowest level first; breakthroughs at current cap. Exhaust
    // affordable upgrades on current team before spending on ship compartments.
    for(;;){
      const ids=state.squad.filter((id):id is string=>id!==null).sort((a,b)=>state.heroes[a]!.level-state.heroes[b]!.level||a.localeCompare(b))
      let upgraded=false
      for(const id of ids){
        const h=state.heroes[id]!,breakthrough=needsHeroBreakthrough(h,config)
        if(!breakthrough&&h.level>=heroLevelCap(h,config))continue
        const cost=breakthrough?heroBreakthroughCost(state,h,config):heroLevelCost(state,h,config)
        if(cost.credits>state.balances.credits||cost.heroXp>state.balances.heroXp||cost.essence>state.balances.essence)continue
        step({type:breakthrough?'hero-breakthrough':'hero-level-up',id});upgraded=true;break
      }
      if(!upgraded)break
    }
    // Personal levels, then Resonance, then gear and ship compartments.
    if(gearEnabled&&state.resonanceLevel!==null){
      while(resonanceUpgrade(state,1,config)?.affordable)step({type:'resonance-upgrade',levels:1})
      selectSquad();prepareGear()
    }
    upgradeGear()
    // Cheap available upgrades, deterministic ties (compartment order).
    for(;;){
      const ids=compartmentIds.map(id=>({id,cost:upgradeCost(state,id,config)})).filter(x=>x.cost&&x.cost.credits<=state.balances.credits&&x.cost.essence<=state.balances.essence).sort((a,b)=>a.cost!.credits-b.cost!.credits)
      if(!ids.length)break
      step({type:'UPGRADE_COMPARTMENT',id:ids[0]!.id})
    }
    // Levels may alter the strongest faction lineup.
    selectSquad();prepareGear()
  }
  function closeWall(n:number,open:boolean){
    if(!stalled)return
    const length=n-stalled.from+(open?1:0)
    maxWall=Math.max(maxWall,length)
    lateMaxWall=Math.max(lateMaxWall,n-(open?0:1)-Math.max(stalled.from,91)+1)
    if(length>3){const cause=(Object.keys(stalled.causes) as Cause[]).sort((a,b)=>stalled!.causes[b]-stalled!.causes[a])[0]!;walls.push({...stalled,to:open?n:n-1,days:length,open,cause})}
    stalled=null
  }
  for(let n=1;n<=days;n++){
    spentToday=emptyWallet()
    if(n===1||(n-1)%90===0)config=waveConfig(base,n,waves)
    const offset=START+(n-1)*DAY_MS
    now=offset+(PLAYER.morningHour-config.training.utcOffsetHours)*HOUR;day=gameDayKeyFallback(now)
    step({type:'COLLECT_AFK'});prepareGear()
    if(loginEnabled)step({type:'daily-login'})
    const weekday=(n-1)%7,ideal=PLAYER.idealDays.includes(weekday)
    sleepStreak=ideal?sleepStreak+1:0
    const week=sleepWeekStart(day);if(week!==lastSleepWeek){sleepWeek=0;lastSleepWeek=week}
    if(ideal)sleepWeek++
    const feed:FeedDay={day,sleep_logged:ideal,bed_before_target:ideal,wake_before_target:ideal,sleep_streak:sleepStreak,sleep_week:sleepWeek,workout_done:PLAYER.workoutDays.includes(weekday),workout_is_pr:false,main_task_done:PLAYER.taskDays.includes(weekday),habits_done:0,habits_total:0,habits_points_done:0,habits_points_total:0}
    // Count the daily ideal-sleep crystals and weekly rewards through the same claim as the game.
    step({type:'CLAIM_SHTAB_DAY',day,serverToday:day,feedDay:feed,claimed:[]})
    const id='sim-'+day
    step({type:'START_TRAINING',id,day,correctedNowMs:now,attempt:trainingAttempt(state,day,trainingZone(now,config))})
    for(let i=0;i<state.training!.games.length;i++){
      const game=state.training!.games[i]!,p=state.brain[game]!
      step({type:'TRAINING_ROUND',id,index:i,game,serverToday:day,round:{rank:p.rank,difficulty:p.difficulty,q:PLAYER.quality,passedAntiAfk:true,durationMs:1000,interrupted:false}})
    }
    selectSquad();spend()
    if(towerHours!==undefined)for(let attempt=0;attempt<config.tower.dailyWins;attempt++){
      const floor=state.towerFloor
      step({type:'tower-battle',floor:floor+1},false)
      if(state.towerFloor===floor)break
      prepareGear();spend()
    }
    now=offset+(PLAYER.eveningHour-config.training.utcOffsetHours)*HOUR
    step({type:'COLLECT_AFK'});spend()
    while(globalStage(state.campaign.chapter,state.campaign.stage)<=PLAYER.safetyStage){
      const {chapter,stage}=state.campaign
      let won=false
      if(state.squad.filter(Boolean).length>=enemyCount(chapter,stage)){
        for(let attempt=0;attempt<PLAYER.maxAttempts;attempt++){
          // applyCommand -> applyCampaignAction -> replayCampaignBattle -> simulateBattle.
          step({type:'battle-resolve',chapter,stage,seed:state.campaignRng})
          battles++
          if(state.lastBattle?.firstClear){won=true;break}
        }
      }
      if(!won){
        if(!stalled)stalled={chapter,stage,from:n,causes:{cap:0,resources:0,power:0,roster:0},resources:{credits:0,heroXp:0,essence:0}}
        const team=state.squad.flatMap(id=>id?[state.heroes[id]!]:[])
        const upgradable=team.filter(h=>needsHeroBreakthrough(h,config)||h.level<heroLevelCap(h,config))
        const costs=upgradable.map(h=>needsHeroBreakthrough(h,config)?heroBreakthroughCost(state,h,config):heroLevelCost(state,h,config))
        const resonance=resonanceUpgrade(state,1,config)
        if(resonance)costs.push(resonance.cost)
        const affordable=costs.some(c=>c.credits<=state.balances.credits&&c.heroXp<=state.balances.heroXp&&c.essence<=state.balances.essence)
        const cause:Cause=team.length<enemyCount(chapter,stage)?'roster':!costs.length?'cap':affordable?'power':'resources'
        stalled.causes[cause]++
        if(cause==='resources')for(const key of ['credits','heroXp','essence'] as const)if(costs.some(c=>c[key]>state.balances[key])){stalled.resources[key]++;blockedDays[key]++}
        if(n<=90)earlyMaxWall=Math.max(earlyMaxWall,n-stalled.from+1)
        break
      }
      closeWall(n,false);if(state.campaign.chapter>1&&firstChapterDay===null)firstChapterDay=n;spend()
    }
    dailySpend.push(spentToday)
    if(PLAYER.checkpoints.includes(n)||n%30===0||n===days){
      const team=state.squad.filter((id):id is string=>id!==null).map(id=>state.heroes[id]!)
      const avg=(key:'level'|'stars')=>Number((team.reduce((sum,h)=>sum+h[key],0)/Math.max(1,team.length)).toFixed(2))
      const spent30=emptyWallet(),window=dailySpend.slice(-30)
      for(const spend of window)for(const key of walletKeys)spent30[key]+=spend[key]
      const reserveDays={credits:spent30.credits?state.balances.credits*window.length/spent30.credits:null,heroXp:spent30.heroXp?state.balances.heroXp*window.length/spent30.heroXp:null,essence:spent30.essence?state.balances.essence*window.length/spent30.essence:null}
      const teamUnits=playerTeam(state,config),neuro=1+neurosyncBonus(state,day,config),ship=shipBattleBonuses(state,config).attackMultiplier
      const power=teamPower(teamUnits,config,neuro,ship)
      const withoutGear={...state,equipment:initialEquipment(state.sessionSeed)}
      const unarmed=teamPower(playerTeam(withoutGear,config),config,neuro,ship)
      const personal=teamPower(playerTeam({...withoutGear,resonanceLevel:null},config),config,neuro,ship)
      const activeGear=activeEquipment().map(({item})=>item)
      const tierCounts=(items:typeof activeGear)=>[0,1,2,3,4].map(tier=>items.filter(i=>i.rarity==='mythic'&&i.tier===tier).length)
      checkpoints.push({day:n,resonance:state.resonanceLevel??0,resonanceCap:state.resonanceLevel===null?0:resonanceCap(state,config).cap,resonancePower:unarmed-personal,resonanceSpend:{...resonanceSpend},mythicTiers:tierCounts(gearEnabled?state.equipment.items:[]),equippedMythicTiers:tierCounts(activeGear),equipXp:gearEnabled?state.equipment.equipXp:0,gearPower:power-unarmed,gearBonus:unarmed?100*(power/unarmed-1):0,legendary:gearEnabled?state.equipment.items.filter(i=>i.rarity==='legendary').length:0,mythic:gearEnabled?state.equipment.items.filter(i=>i.rarity==='mythic').length:0,equippedLegendary:activeGear.filter(i=>i.rarity==='legendary').length,equippedMythic:activeGear.filter(i=>i.rarity==='mythic').length,gearCount:gearEnabled?state.equipment.items.length:0,gearLevel:activeGear.length?activeGear.reduce((sum,i)=>sum+i.level,0)/activeGear.length:0,gearDrops:gearEnabled?state.equipment.serial:0,gearSalvaged,gearCreditSpend,loginCrystals,reserveDays,spent30,blockedDays:{...blockedDays},...state.campaign,level:avg('level'),stars:avg('stars'),crystals,summons,ssr:ssr().filter(u=>state.heroes[u.heroId]).length,chests,attempts:battles,maxWall:Math.max(maxWall,stalled?n-stalled.from+1:0),caps:team.filter(h=>h.level>=heroLevelCap(h,config)&&!needsHeroBreakthrough(h,config)).length,credits:state.balances.credits,heroXp:state.balances.heroXp,essence:state.balances.essence,power,enemyPower:teamPower(enemyTeam(state.campaign.chapter,state.campaign.stage,config),config),catalog:config.heroes.catalog.length,owned:Object.keys(state.heroes).length,ownedStars:Object.values(state.heroes).reduce((sum,h)=>sum+h.stars,0)/Math.max(1,Object.keys(state.heroes).length),newPulls,starPulls,shardPulls})
    }
  }
  closeWall(days,true)
  const score=checkpoints.reduce((sum,r)=>{const t=TARGETS[r.day];if(!t)return sum;const mid=(t[0]+t[1])/2;return sum+Math.abs(Math.log(r.chapter/mid))},0)
  return {variant,seed,waves,mode,firstChapterDay,earlyMaxWall,lateMaxWall,finalTeam:state.squad.map(id=>id?{id,...state.heroes[id]}:null),finalShip:state.compartments,checkpoints,walls,maxWall,battles,score,elapsedMs:Date.now()-started,truncated:globalStage(state.campaign.chapter,state.campaign.stage)>PLAYER.safetyStage,config:{campaign:config.campaign,costGrowth:config.heroes.costGrowth,levelHours:config.heroes.levelHours,baseHourly:config.baseHourly}}
}

export type Run=ReturnType<typeof runProgression>
// Nearest-rank p10/p90; median is mean of central two (20 seeds).
export function quantile(values:number[],p:number){
 const a=[...values].sort((x,y)=>x-y)
 if(!a.length)throw Error('Empty sample')
 if(p===.5&&a.length%2===0)return (a[a.length/2-1]!+a[a.length/2]!)/2
 return a[Math.max(0,Math.ceil(p*a.length)-1)]!
}
export function summarize(runs:Run[]){
 const points=runs[0]!.checkpoints.map(row=>{
   const rows=runs.map(r=>r.checkpoints.find(x=>x.day===row.day)!)
   const balances=Object.fromEntries(walletKeys.map(k=>[k,{median:quantile(rows.map(r=>r[k]),.5),p90:quantile(rows.map(r=>r[k]),.9),reserveDays:quantile(rows.map(r=>r.reserveDays[k]??1e9),.5),reserveP90:quantile(rows.map(r=>r.reserveDays[k]??1e9),.9),blockedDays:rows.reduce((sum,r)=>sum+r.blockedDays[k],0)}]))
   const chapters=rows.map(r=>r.chapter),median=quantile(chapters,.5),p10=quantile(chapters,.1),p90=quantile(chapters,.9)
   const gear=Object.fromEntries((['equipXp','gearPower','gearBonus','legendary','mythic','equippedLegendary','equippedMythic','gearCount','gearLevel','gearDrops','gearSalvaged','gearCreditSpend','loginCrystals'] as const).map(k=>[k,quantile(rows.map(r=>r[k]),.5)]))
   const resonance={level:quantile(rows.map(r=>r.resonance),.5),cap:quantile(rows.map(r=>r.resonanceCap),.5),power:quantile(rows.map(r=>r.resonancePower),.5)}
   return {day:row.day,balances,gear,resonance,median,p10,p90,ratio:p10/median,stars:quantile(rows.map(r=>r.stars),.5),ownedStars:quantile(rows.map(r=>r.ownedStars),.5),power:quantile(rows.map(r=>r.power),.5),caps:quantile(rows.map(r=>r.caps),.5),ssr:quantile(rows.map(r=>r.ssr),.5),starPulls:quantile(rows.map(r=>r.starPulls),.5),summons:quantile(rows.map(r=>r.summons),.5),newPulls:quantile(rows.map(r=>r.newPulls),.5),shardPulls:quantile(rows.map(r=>r.shardPulls),.5),level:quantile(rows.map(r=>r.level),.5),crystals:quantile(rows.map(r=>r.crystals),.5),catalog:row.catalog,owned:quantile(rows.map(r=>r.owned),.5)}
 })
 const milestones=points.filter(p=>TARGETS[p.day])
 const maxWall=Math.max(...runs.map(r=>r.earlyMaxWall)),maxLateWall=Math.max(...runs.map(r=>r.lateMaxWall))
 const inRange=milestones.filter(p=>p.median>=TARGETS[p.day]![0]&&p.median<=TARGETS[p.day]![1]).length
 const score=milestones.reduce((n,p)=>n+Math.abs(Math.log(p.median/((TARGETS[p.day]![0]+TARGETS[p.day]![1])/2)))+(p.day>=365?Math.max(0,.7-p.ratio)*3:0),0)+Math.max(0,maxWall-10)*.06+Math.max(0,maxLateWall-30)*.02
 return {points,maxWall,maxLateWall,longMaxWall:Math.max(...runs.map(r=>r.maxWall)),medianMaxWall:quantile(runs.map(r=>r.maxWall),.5),wallCounts:runs.map(r=>({seed:r.seed,early:r.earlyMaxWall,late:r.lateMaxWall,max:r.maxWall,count:r.walls.length})),inRange,score,elapsedMs:runs.reduce((n,r)=>n+r.elapsedMs,0),firstChapterDays:runs.map(r=>r.firstChapterDay),worst:runs.map(r=>({seed:r.seed,wall:r.earlyMaxWall,walls:r.walls.filter(w=>w.from<=90&&w.days>7),chapters:r.checkpoints.filter(p=>TARGETS[p.day]).map(p=>p.chapter)}))}
}
export function representative(runs:Run[],p:number){
 const ordered=[...runs].sort((a,b)=>{const x=a.checkpoints.at(-1)!,y=b.checkpoints.at(-1)!;return globalStage(x.chapter,x.stage)-globalStage(y.chapter,y.stage)||a.seed-b.seed})
 return ordered[Math.max(0,Math.ceil(p*ordered.length)-1)]!
}
export function powerBudget(runs:Run[],variant:string){
 const config=scenario(variant),at90=runs.map(r=>r.checkpoints.find(p=>p.day===90)!)
 const anchor=quantile(at90.map(p=>p.power/p.enemyPower),.5)
 const target=(d:number)=>d<=180?27+(45-27)*(d-90)/90:d<=365?45+(70-45)*(d-180)/185:70+(95-70)*(d-365)/365
 const days=[90,120,150,180,210,240,270,300,330,360,365,390,420,450,480,510,540,570,600,630,660,690,720,730]
 let prevNeed=0,prevActual=0,prevDay=90
 return days.map(day=>{
   const chapter=Math.round(target(day))
   const need=anchor*quantile(Array.from({length:20},(_,i)=>teamPower(enemyTeam(chapter,i+1,config),config)),.5)
   const actual=quantile(runs.map(r=>r.checkpoints.find(p=>p.day===day)!.power),.5)
   const months=(day-prevDay)/30
   const needed=months>0?100*((need/prevNeed)**(1/months)-1):0
   const given=months>0?100*((actual/prevActual)**(1/months)-1):0
   const deficit=months>0?100*((need/prevNeed/(actual/prevActual))**(1/months)-1):0
   prevDay=day;prevNeed=need;prevActual=actual
   return {day,chapter,need:Math.round(need),actual,needed,given,deficit,cumulativeGap:100*(need/actual-1)}
 })
}
