/** Factions with comfort-specific backgrounds; level 1 keeps the original asset name. */
export const layeredCabinFactions:readonly string[]=['abyss']
export function cabinBackgroundFor(faction:string,comfort:number):string {
 return 'cabin-'+faction+(layeredCabinFactions.includes(faction)&&comfort>1?'-'+comfort:'')
}
interface FigureStage {trust:number;asset:string}
const figureStages:Readonly<Record<string,readonly FigureStage[]>>={vale:[{trust:0,asset:'vale-fig-1'}]}
export function figureFor(heroId:string,trust:number):string|null {
 const stages=figureStages[heroId]
 return stages?.filter(stage=>trust>=stage.trust).at(-1)?.asset??stages?.[0]?.asset??null
}
