import type { TowerState,TowerCapacity } from '../../../core'
import type { BrainRound } from '../contracts'
export const TOWER_TASKS=6
export const TOWER_PREVIEW_MS=4000
export const TOWER_PEEK_MULTIPLIER=.7
export const towerRankNames=['Три шара','Длинный маршрут','Четыре шара','Цель по памяти','В уме и по памяти'] as const
export type TowerMode='normal'|'memory'|'mental'
export interface TowerTask { start:TowerState; goal:TowerState; optimal:number; mode:TowerMode; options:number[] }
export interface TowerRound extends BrainRound { capacity:TowerCapacity; tasks:TowerTask[] }
export type TowerEvent={type:'start';index:number;atMs:number}|{type:'move';index:number;from:number;to:number;atMs:number}|{type:'peek';index:number;atMs:number}|{type:'guess';index:number;value:number;atMs:number}
export interface TowerTaskResult { solved:boolean; moves:number; optimal:number; q:number; peeked:boolean; mode:TowerMode }
export interface TowerStats { tasks:TowerTaskResult[]; solved:number; durationMs:number }
export interface TowerProjection { index:number; board:TowerState; startedAt:number|null; moves:number; peeked:boolean; results:TowerTaskResult[]; ended:boolean }
