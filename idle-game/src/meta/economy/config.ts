export const currenciesA = ['credits', 'heroXp', 'essence'] as const
export type CurrencyA = typeof currenciesA[number]
export type Currency = CurrencyA | 'crystals'
export type Amounts = Record<Currency, number>
export const currencies = [...currenciesA, 'crystals'] as const
export const zeroAmounts = (): Amounts => ({ credits: 0, heroXp: 0, essence: 0, crystals: 0 })

// All coefficients are hypotheses, not tuned to pass the simulator.
export const economyConfig = {
  configVersion: 1,
  breakthroughEnabled: false,
  chapterGrowth: 1.07,
  baseHourly: { credits: 120, heroXp: 80, essence: 12 },
  // allReward grants N hours of each A currency; the bag must distribute the same total currency-hours.
  bagValueScale: currenciesA.length,
  bagSlots: { credits: 5, heroXp: 4, essence: 3 },
  training: { hours: 7, crystals: 75, repeat: 0.3, further: 0.02, completionWeight: 0.75,
    utcOffsetHours:5, zones:{morning:[4,12],day:[12,18],evening:[18,23]} },
  barbell: { hours: 5, slots: 3, crystals: 40, prHours: 2, prSlots: 1, prCrystals: 30, streakRate: 0.03, streakCap: 0.30, maxGapDays: 3 },
  wellbeing: { hours: 5, crystals: 30, streakRate: 0.02, streakCap: 0.25 },
  mainTask: { hours: 1, crystals: 20 },
  ship: { minLevel: 1, maxLevel: 35, creditBase: 400, creditGrowth: 1.14, essenceEvery: 5, essencePerLevel: 20,
    afkMin: 4, afkMax: 6, storageMin: 12, storageMax: 48 },
  rollbackToleranceMs: 60_000,
}
export type EconomyConfig = typeof economyConfig
export function hourlyRate(currency: CurrencyA, chapter: number, config: EconomyConfig): number {
  const c = config.breakthroughEnabled ? Math.max(1, chapter) : 1
  return config.baseHourly[currency] * config.chapterGrowth ** (c - 1)
}
