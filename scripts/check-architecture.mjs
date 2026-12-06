import { ESLint } from 'eslint'
import assert from 'node:assert/strict'
import console from 'node:console'

const eslint = new ESLint()
const checks = [
  ['web/src/app/router.ts', "import { authRepository } from '@/api'; void authRepository", false],
  ['web/src/app/router.ts', "import { authRepository } from '@/api/auth'; void authRepository", true],
  ['web/src/app/router.ts', "import { authRepository } from '../api/auth'; void authRepository", true],
  ['web/src/shared/dates.ts', "import { authRepository } from '@/api'; void authRepository", true],
  ['web/src/modules/sections/index.ts', "import { router } from '@/app/router'; void router", true],
  ['web/src/modules/sections/index.ts', "import { createClient } from '@supabase/supabase-js'; void createClient", true],
  ['web/src/modules/today/TodayView.vue', "<script setup lang='ts'>import { useMoney } from '@/modules/money'; void useMoney</script>", true],
]
for (const [filePath, code, rejected] of checks) {
  const [result] = await eslint.lintText(code, { filePath })
  const violations = result.messages.filter(({ ruleId }) => ['boundaries/dependencies', 'no-restricted-imports'].includes(ruleId))
  assert.equal(violations.length > 0, rejected, `${filePath}: ${code}`)
}
console.log(`${checks.length} architecture checks passed`)
