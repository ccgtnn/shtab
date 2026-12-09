import { defaultBattleRules, defaultFactionRules, type HeroStats, type Role } from '../../core';
import { seasonCalendar } from '../events';
import { itemCatalog } from '../item-catalog';
import { heroCatalog,campaignEnemyCatalogIds } from '../hero-catalog';
export const currenciesA = ['credits', 'heroXp', 'essence'] as const;
export type CurrencyA = typeof currenciesA[number];
export type Currency = CurrencyA | 'crystals';
export type Amounts = Record<Currency, number>;
export const currencies = [...currenciesA, 'crystals'] as const;
export const zeroAmounts = (): Amounts => ({ credits: 0, heroXp: 0, essence: 0, crystals: 0 });
// First-quarter multi-seed calibration; late game remains diagnostic. See docs/archive/progression-sim.md.
export const economyConfig = {
    configVersion: 1,
    items: itemCatalog,
    seasons: seasonCalendar,
    breakthroughEnabled: true,
    chapterGrowth: 1.07,
    baseHourly: { credits: 120, heroXp: 80, essence: 12 },
    // allReward grants N hours of each A currency; the bag must distribute the same total currency-hours.
    bagValueScale: currenciesA.length,
    bagSlots: { credits: 5, heroXp: 4, essence: 3 },
    training: {
        hours: 7, crystals: 75, repeat: 0.3, further: 0.02, completionWeight: 0.75,
        utcOffsetHours: 5, zones: { morning: [4, 12], day: [12, 18], evening: [18, 22] }
    },
    barbell: { hours: 5, slots: 3, crystals: 400, prHours: 2, prSlots: 1, prCrystals: 500, streakRate: 0.03, streakCap: 0.30, maxGapDays: 3 },
    reps: { crystalsPerRep: 1, dailyLimit: 200 },
    tasks: { crystalsPerWeight: 50, dailyWeightCap: 12 },
    idealSleep: { crystals: 250 },
    sleepWeek: [{nights:3,crystals:1000},{nights:5,crystals:2000},{nights:7,crystals:1000}],
    sleepStreak: { short: { every: 3, crystals: 1000 }, long: { every: 6, crystals: 3000 } },
    tower: {
        unlockChapter: 10, dailyWins: 10, towerEssenceHours: 8, creditHours: .1, bossCrystals: 300, match3: {
            tiles: {
                energy: { perTile: 1,
                    cap: 50 }, rage: { perTile: .5, cap: 12.5 }, shield: { perTile: .5, cap: 15 }, heal: { perTile: 1.5, cap: 45 }, strike: { perTile: .5,
                    cap: 7.5 }
            }, consolation: { crystals: 10, minMoves: 10, dailyLimit: 5 }, maxMoves: 200, minMoveGapMs: 100, boardTargetMs: 60000,
            boardMinTimeScale: .1, boardMaxTimeScale: 1
        }
    },
    bonusBoard: {
        baseMs: 60000, extraMsPerTile: 1000, extraMsCap: 30000, minMoveGapMs: 200, maxMoves: 450, resourceHoursPerTile: .02, resourceHoursCap: 1, equipXpPerTile: 2, equipXpCap: 100
    },
    dailyLogin: { crystals: 50 },
    equipment: {
        maxItems: 200, maxLevels: { common: 5, rare: 10, epic: 15, legendary: 20, mythic: 30 }, upgradeFactors: { common: 1,
            rare: 1.5, epic: 2.5, legendary: 4, mythic: 7 }, refinement: { chapters: [40, 55, 70, 85], xpBase: 20000, costGrowth: 2,
            statGrowth: 1.15 }, base: { common: .04, rare: .07, epic: .11, legendary: .16, mythic: .22 }, levelStep: .1, boosterFactor: .5,
        factionFactor: 1.3, normalChance: .2, afkHours: 8, rarityBands: [
            { chapter: 1, weights: [75, 25, 0, 0, 0] },
            { chapter: 4, weights: [60, 32, 8, 0, 0] }, { chapter: 10, weights: [45, 38, 17, 0, 0] }, { chapter: 15, weights: [30,
                    40, 27, 3, 0] }, { chapter: 30, weights: [20, 35, 33, 10, 2] }
        ], legendaryStep: .3, mythicStep: .1, mythicMax: 6,
        commonMin: 10, chapterLegendary: 20, xpBase: 100, xpGrowth: 1.07, creditBase: 200, creditGrowth: 1.22, salvage: { common: 30,
            rare: 90, epic: 300, legendary: 1000, mythic: 3000 }, refund: .8
    },
    chest: { threshold: 60, points: { barbell: 2, ideal_sleep: 2, main_task: 1 } },
    wellbeing: { hours: 5, crystals: 30, streakRate: 0.02, streakCap: 0.25 },
    mainTask: { hours: 1, crystals: 400 },
    ship: {
        minLevel: 1, maxLevel: 35, creditBase: 400, creditGrowth: 1.14, essenceEvery: 5, essencePerLevel: 20,
        afkMin: 4, afkMax: 6, storageMin: 12, storageMax: 48,
        bridgeCrystalMax: .50, armoryAttackMax: .15, cabinsDiscountMax: .20, reactorEnergyMax: 30
    },
    // Approved v0.2 starting hypotheses; see idle-game/docs/v02-crew-campaign.md.
    heroes: {
        catalog: heroCatalog, initialStars: 1, rarityCap: { R: 3, SR: 4, SSR: 5 },
        rarityMultiplier: { R: 1, SR: 1.15, SSR: 1.3 }, starBonus: .15, levelBonus: .05,
        roles: {
            tank: { hp: 1400, attack: 80, defense: 160, attackSpeed: .8 }, fighter: { hp: 1050, attack: 120, defense: 100,
                attackSpeed: 1 }, shooter: { hp: 750, attack: 170, defense: 60, attackSpeed: 1.2 }, mage: { hp: 700, attack: 180,
                defense: 55, attackSpeed: .9 }, support: { hp: 1000, attack: 100, defense: 90, attackSpeed: 1 }
        } satisfies Record<Role, HeroStats>,
        // Frozen pre-release profile for campaign enemies and golden fixtures.
        enemyStatFactors: {
            eliana:{attack:1.1,hp:.85}, ragna:{attack:1.05,hp:1.1},
            vespera:{attack:.78,hp:.90}, yunona:{hp:.75,attack:.75,defense:.9},
            ingrid: { hp: .80, defense: .80, attack: .70, attackSpeed: .55 }, snezhana: { attack: .65, attackSpeed: .70 },
            selena: { attackSpeed: .52, attack: .95 }, nox: { attack: .65, attackSpeed: .95 }, airi: { attack: .72 }, pix: { attack: 1.5 },
            mia: { attack: 1.1 }, runa: { attack: 1.2 }, echo: { attack: 1.15, hp: 1.15 }, vale: { attack: 1.2 }, gretta: { hp: .85,
                defense: .95 }, kaeli: { attack: 1.30, hp: 1.20 }, sirin: { attack: 1.30, hp: 1.08 }, bronnie: { attack: 1.18,
                hp: 1.20 }, tea: { hp: 1.18, attack: 1.12 }, morra: { hp: .95 }
        } as Readonly<Record<string, Partial<HeroStats>>>,
        // Approved release profile for player heroes; skills and rarity multipliers are separate.
        statFactors: {
            lyra: { hp: 1.69, attack: 1.69 },
            seira: { hp: .95, attack: .95 },
            mia: { attack: 1.03, hp: .93 },
            nox: { attack: 1.08, attackSpeed: .95, hp: 1.66 },
            vale: { attack: 1.39, hp: 1.16 },
            tara: { hp: .97, attack: .97 },
            airi: { attack: 1.21, hp: 1.68 },
            gretta: { hp: .81, defense: .95, attack: .96 },
            pix: { attack: 1.4, hp: .93 },
            selena: { attackSpeed: .52, attack: 1.89, hp: 1.98 },
            echo: { attack: 1.26, hp: 1.26 },
            runa: { attack: 1.3, hp: 1.08 },
            kaeli: { attack: 1.3, hp: 1.2 },
            oriel: { hp: 1.27, attack: 1.27 },
            morra: { hp: .6, attack: .63 },
            sirin: { attack: 1.73, hp: 1.44 },
            bronnie: { attack: 1.13, hp: 1.15 },
            volta: { hp: 1.18, attack: 1.18 },
            tea: { hp: .9, attack: .85 },
            astrid: { hp: 1.02, attack: 1.02 },
            ingrid: { hp: 1.19, defense: .8, attack: 1.04, attackSpeed: .55 },
            kira: { hp: 1.41, attack: 1.41 },
            ferra: { hp: 1.56, attack: 1.56 },
            snezhana: { attack: 1.17, attackSpeed: .7, hp: 1.8 },
            eliana: { attack: 1.72, hp: 1.32 },
            vespera: { attack: 1.19, hp: 1.37 },
            ragna: { attack: 1.42, hp: 1.49 },
            yunona: { hp: 1.07, attack: 1.07, defense: .9 },
            talia: { hp: 1.4, attack: 1.4 },
            deya: { hp: 1.15, attack: 1.15 },
            sola: { hp: 1.29, attack: 1.29 },
            neris: { hp: 1.82, attack: 1.82 },
            korvi: { hp: 1.07, attack: 1.07 },
            dina: { hp: 1.34, attack: 1.34 },
            jun: { hp: 1.13, attack: 1.13 },
            bastia: { hp: .96, attack: .96 },
            khrony: { hp: 1.87, attack: 1.87 },
            mirazh: { hp: 1.38, attack: 1.38 },
            lu: { hp: 1.15, attack: 1.15 }
        } as Readonly<Record<string, Partial<HeroStats>>>,
        maxLevel: 100, capBase: 20, capPerStar: 15, finalStars: 5, finalBreakthroughLevel: 95, breakthroughEvery: 10,
        levelHours: 2.4, levelCreditsFactor: .65, levelXpFactor: 1.45, breakthroughHours: 20, costGrowth: 1.05, shardsPerDuplicate: 1,
        factionBonus: { ...defaultFactionRules },
    },
    resonance: {
        chapter: 25, capBase: 100, capOwned: 1, capMaxStars: 2, capMaxSsr: 3,
        priceAnchor: 40, prices: { credits: 6000, heroXp: 4000, essence: 82000 }, growth: 1.081,
    },
    neurosync: { minBonus: .15, maxBonus: .25 },
    campaign: {
        enemyLevelLinear: .025, enemyLevelLog: 20, enemyLevelLogScale: 10, enemyLevelEarlyRelief: .95,
        enemyLevelReliefStages: 110, enemyLevelLateStart: 540, enemyLevelLateLinear: .008, enemyLevelLateLog: 20,
        releaseGrowthStart: 40, releaseGrowthSpan: 260, releaseGrowthBonus: .15,
        enemyPowerNormalization: 1, enemyCatalogIds: campaignEnemyCatalogIds as readonly string[] | undefined, endlessLateGrowth: 1.000235,
        endlessLateStart: 900, bossSpeedExponent: 0, stageBossScale: 1.15, chapterBossScale: 1.3, endlessGrowth: 1.00065,
        endlessMidGrowth: 1.00164 as number | undefined, afkPerStage: .03, afkCap: 3, hours: { normal: .5, stageBoss: 1,
            chapterBoss: 2 }, crystals: { normal: 10, stageBoss: 30, chapterBoss: 50 }
    },
    battle: { ...defaultBattleRules, meanAttackSpeed:1.2 },
    safe:{basePrincipal:3000,principalPerLevel:70,startLevel:0,maxLevel:100,upgradeCreditsBase:500,upgradeCreditsGrowth:1.08,essenceEvery:10,essencePerLevel:10,minRate:4,maxRate:15,startRate:4,rateStep:1,weekDays:7,unitsPerCrystal:700},
    factionChest: {prices:[3500,3800,4200,4600,5000]},
    summon: {
        singleCost: 150, batchCost: 1350, batchSize: 10, chances: { R: .670, SR: .30, SSR: .025, beyond: .005 }, pityLimit: 50,
        wishlistLimit: 5, wishlistChance: .75, starterUnique: 5, starterBalanced: true, shardCost: 30
    },
    rollbackToleranceMs: 60000,
};
export type EconomyConfig = typeof economyConfig;
export function hourlyRate(currency: CurrencyA, chapter: number, config: EconomyConfig): number {
    const c = config.breakthroughEnabled ? Math.max(1, chapter) : 1;
    return config.baseHourly[currency] * config.chapterGrowth ** (c - 1);
}
