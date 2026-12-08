import type { CommandError } from '../meta'
export function actionErrorMessage(code:CommandError):string {
  if(code==='INSUFFICIENT_RESOURCES')return 'Не хватает ресурсов'
  if(code==='MAX_LEVEL'||code==='RESET_LIMIT'||code==='STARTER_USED')return 'Достигнут максимум'
  return 'Сейчас это недоступно'
}
