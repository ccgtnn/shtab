import { ESLint } from 'eslint'
import assert from 'node:assert/strict'
import console from 'node:console'

const eslint = new ESLint()
const checks = [
  ['idle-game/src/meta/brain.ts', "import '../../../idle-game-brain/src/logic'", false],
  ['idle-game/src/meta/index.ts', "import '../../../idle-game-brain/src/logic'", true],
  ['idle-game/src/app/index.ts', "import '../../../idle-game-brain/src/ui'", true],
  ['idle-game/src/meta/brain.ts', "export const load=()=>import('../../../idle-game-brain/src/ui')", false],
  ['idle-game-brain/src/logic.ts', "import '../../idle-game/src/meta'", true],
  ['idle-game-brain/src/logic.ts', "import '../../idle-game/src/app'", true],
  ['idle-game-brain/src/logic.ts', "import '../../idle-game-cabins/src/logic'", true],
  ['idle-game-brain/src/logic.ts', 'void Date; void window; void document', true],
  ['idle-game-brain/src/logic.ts', 'Math.random()', true],
  ['idle-game/src/meta/beyond.ts', "export * from '../../../idle-game-beyond/src/logic'", false],
  ['idle-game/src/meta/beyond.ts', "export const load=()=>import('../../../idle-game-beyond/src/ui')", false],
  ['idle-game/src/meta/index.ts', "import '../../../idle-game-beyond/src/logic'", true],
  ['idle-game/src/app/index.ts', "import '../../../idle-game-beyond/src/ui'", true],
  ['idle-game-beyond/src/logic.ts', "import '../../idle-game/src/core'", false],
  ['idle-game-beyond/src/logic.ts', "import '../../idle-game/src/app/index'", true],
  ['idle-game-beyond/src/ui.ts', "import '../../idle-game/src/app'", true],
  ['idle-game-beyond/src/ui.ts', "import '../../idle-game-cabins/src/ui'", true],
  ['idle-game-beyond/src/logic.ts', "import '../../idle-game-events/src/seasons'", true],
  ['idle-game/src/meta/events.ts', "export * from '../../../idle-game-events/src/seasons'", false],
  ['idle-game/src/meta/index.ts', "import '../../../idle-game-events/src/seasons'", true],
  ['idle-game/src/app/index.ts', "import '../../../idle-game-events/src/seasons'", true],
  ['idle-game-events/src/seasons.ts', "import '../../idle-game/src/app'", true],
  ['idle-game-events/src/seasons.ts', "import '../../idle-game-cabins/src/logic'", true],
  ['idle-game-cabins/src/logic.ts', "import '../../idle-game-events/src/seasons'", true],
  ['idle-game-cabins/src/ui.ts', "import '../../idle-game-events/src/seasons'", true],
  ['idle-game-cabins/src/logic.ts', "import '../../idle-game/src/meta'", true],
  ['idle-game-cabins/src/ui.ts', "import '../../web/src/app'", true],
  ['idle-game/src/meta/index.ts', "import '../../../idle-game-cabins/src/ui'", true],
  ['idle-game/src/meta/index.ts', "import '../../../idle-game-cabins/src/logic'", true],
  ['idle-game/src/app/index.ts', "import '../../../idle-game-cabins/src/CabinsView.vue'", true],
  ['idle-game/src/app/index.ts', "import '../../../idle-game-cabins/src/ui'", true],
  ['idle-game/src/core/index.ts', "import '../engines'", true],
  ['idle-game/src/core/index.ts', "import '../infra'", true],
  ['idle-game/src/core/index.ts', "import '../meta'", true],
  ['idle-game/src/core/index.ts', "import '../app'", true],
  ['idle-game/src/engines/index.ts', "import '../core'", false],
  ['idle-game/src/engines/index.ts', "import '../infra'", true],
  ['idle-game/src/infra/index.ts', "import '../core'", false],
  ['idle-game/src/infra/index.ts', "import '../engines'", true],
  ['idle-game/src/meta/index.ts', "import '../engines'", false],
  ['idle-game/src/meta/index.ts', "import '../infra'", true],
  ['idle-game/src/app/index.ts', "import '../infra'", false],
  ['idle-game/src/app/index.ts', "import '../../../web/src/api/index.ts'", true],
  ['web/src/app/index.ts', "import '../../../idle-game/src/app/index.ts'", true],
  ['idle-game/src/engines/index.ts', "import { ref } from 'vue'; void ref", true],
  ['idle-game/src/meta/index.ts', "import { createPinia } from 'pinia'; void createPinia", true],
  ['idle-game/src/core/index.ts', "import { createClient } from '@supabase/supabase-js'; void createClient", true],
  ['idle-game/src/core/index.ts', 'void document; void localStorage; void Date.now()', true],
  ['idle-game/src/engines/index.ts', 'void globalThis; void performance.now()', true],
  ['idle-game/src/app/App.vue', '<template><div v-html="value" /></template>', true],
]
// Exercise every module pair, including types and dynamic/UI imports.
const modules=[['cabins','logic'],['events','seasons'],['beyond','logic'],['brain','logic']]
for(const [source,entry] of modules){
 for(const [target,targetEntry] of modules){
  if(source===target)continue
  for(const code of [
   `import '../../idle-game-${target}/src/${targetEntry}'`,
   `export type { MissingType } from '../../idle-game-${target}/src/${targetEntry}'`,
   `export const load=()=>import('../../idle-game-${target}/src/${targetEntry}')`,
  ])checks.push([`idle-game-${source}/src/${entry}.ts`,code,true])
  if(source!=='events')checks.push([`idle-game-${source}/src/ui.ts`,`import '../../idle-game-${target}/src/${targetEntry}'`,true])
 }
}
for(const [module,files] of [
 ['cabins',['logic','trust','calendar','content/greetings']],
 ['events',['seasons','tree','faction-chests','season-calendar','contracts']],
 ['beyond',['logic']],
])for(const file of files)for(const code of ['void Date','void window','void document','Math.random()'])checks.push([`idle-game-${module}/src/${file}.ts`,code,true])
checks.push(
 ['idle-game/src/meta/cabins.ts',"export { initialCabins } from '../../../idle-game-cabins/src/logic'",false],
 ['idle-game/src/meta/cabins.ts',"export const load=()=>import('../../../idle-game-cabins/src/ui')",false],
 ['idle-game/src/meta/commands.ts',"import '../../../idle-game-cabins/src/logic'",true],
 ['idle-game/src/meta/state.ts',"import '../../../idle-game-cabins/src/logic'",true],
 ['idle-game-events/src/seasons.ts',"import '../../idle-game/src/core'",false],
 ['idle-game-events/src/seasons.ts',"import type { SaveState } from '../../idle-game/src/meta/state'",true],
 ['idle-game-events/src/seasons.ts',"import '../../idle-game/src/meta'",true],
 ['idle-game-events/src/seasons.ts',"import '../../idle-game/src/engines'",true],
 ['idle-game-events/src/seasons.ts',"import '../../idle-game/src/infra'",true],
 ['idle-game-events/src/seasons.ts',"import '../../idle-game/src/ui/index'",true],
)
for (const [filePath, code, rejected] of checks) {
  const [result] = await eslint.lintText(code, { filePath })
  const violations = result.messages.filter(({ ruleId }) =>
    ['boundaries/dependencies', 'no-restricted-imports', 'no-restricted-globals', 'no-restricted-properties', 'vue/no-v-html'].includes(ruleId))
  assert.equal(violations.length > 0, rejected, `${filePath}: ${code}`)
}
console.log(`${checks.length} game architecture checks passed`)
