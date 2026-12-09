import type { TrainingSlot } from '../../meta'
export const zoneNames:Record<TrainingSlot,string>={morning:'Утро',day:'День',evening:'Вечер',free:'Свободная'}
export const gameNames:Record<string,string>={navigator:'Навигатор',stroop:'Тест Струпа',memory:'Мемори',hiddenrule:'Скрытое правило',nback:'N-Back',tower:'Башня'}

export const rankNames = ['Кадет', 'Пилот', 'Навигатор', 'Командор', 'Адмирал'] as const
export function rankLabel(rank: number) { return rankNames[rank - 1] ?? rankNames[0] }
