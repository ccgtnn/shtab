export const shapes=['circle','square','triangle','diamond','star','hexagon','cross','drop'] as const
export const colors=['blue','orange','teal','pink','yellow','purple'] as const
export const memoryPatterns=['solid','outline','stripe','dots'] as const
export const allPatterns=[...memoryPatterns,'grid'] as const
export const memoryCounts=[1,2,3] as const
export const allCounts=[...memoryCounts,4,5] as const
type Pattern=typeof allPatterns[number]
type Count=typeof allCounts[number]
export interface ProceduralFace<P extends Pattern=Pattern,C extends Count=Count> {
  shape:typeof shapes[number]; color:typeof colors[number]; pattern:P; count:C
}
// Shared Cartesian product; explicit domains keep Memory's original deck and RNG order.
export function generateCardFaces<P extends Pattern,C extends Count>(
  forms:readonly ProceduralFace['shape'][],hues:readonly ProceduralFace['color'][],textures:readonly P[],counts:readonly C[],
):ProceduralFace<P,C>[] {
  return forms.flatMap(shape=>hues.flatMap(color=>textures.flatMap(pattern=>counts.map(count=>({shape,color,pattern,count})))))
}
