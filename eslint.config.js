import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import vue from 'eslint-plugin-vue'
import boundaries from 'eslint-plugin-boundaries'

export default tseslint.config(
  { ignores: ['node_modules/**', 'web/dist/**', 'web/src/api/database.types.ts', 'coverage/**', 'supabase/.temp/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    files: ['web/src/**/*.{ts,vue}'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] }, globals: { Event: 'readonly', KeyboardEvent: 'readonly', Node: 'readonly', HTMLButtonElement: 'readonly', PointerEvent: 'readonly', HTMLSelectElement: 'readonly', HTMLInputElement: 'readonly', HTMLElement: 'readonly', HTMLDialogElement: 'readonly', document: 'readonly', localStorage: 'readonly', indexedDB: 'readonly', crypto: 'readonly', IDBDatabase: 'readonly', IDBTransactionMode: 'readonly', IDBObjectStore: 'readonly', IDBRequest: 'readonly' } },
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/elements': [
        { type: 'app', pattern: 'web/src/app' },
        { type: 'shared', pattern: 'web/src/shared' },
        { type: 'api', pattern: 'web/src/api' },
        { type: 'module', pattern: 'web/src/modules/*', capture: ['module'] },
        { type: 'idle-game', pattern: 'idle-game' },
      ],
      'boundaries/files': [{ pattern: 'web/src/main.ts', category: 'bootstrap' }, { pattern: 'web/src/test-setup.ts', category: 'test' }],
      'import/resolver': { typescript: { project: './web/tsconfig.json', extensions: ['.ts', '.vue', '.js', '.css'] } },
    },
    rules: {
      'vue/multi-word-component-names': 'off',
      'boundaries/dependencies': ['error', { default: 'disallow', policies: [
        { from: { file: { categories: 'bootstrap' } }, allow: { to: { element: { type: 'app', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'app' } }, allow: { to: { element: { type: ['shared', 'api', 'module'], fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'module' } }, allow: { to: { element: { type: ['shared', 'api'], fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'api' } }, allow: { to: { element: { type: 'shared', fileInternalPath: 'index.ts' } } } },
      ] }],
      'boundaries/no-unknown-files': 'error',
    },
  },
  {
    files: ['web/**/*.{ts,vue,js,mjs}'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: ['**/idle-game', '**/idle-game/**'], message: 'Web and idle-game are isolated projects.' }] }] },
  },
  {
    files: ['web/src/**/*.{ts,vue}'], ignores: ['web/src/api/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: ['@supabase/*'], message: 'Supabase belongs exclusively to src/api; use its public index.ts.' }, { group: ['**/idle-game', '**/idle-game/**'], message: 'Web and idle-game are isolated projects.' }] }] },
  },
  {
    files: ['idle-game/**/*.{ts,vue,js,mjs}'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] }, globals: { document: 'readonly', HTMLElement: 'readonly' } },
    rules: {
      'vue/no-v-html': 'error',
      'no-restricted-imports': ['error', { patterns: [{ group: ['**/web', '**/web/**'], message: 'Web and idle-game are isolated projects.' }] }],
    },
  },
  {
    files: ['idle-game/src/**/*.{ts,vue}'],
    plugins: { boundaries },
    settings: {
      'boundaries/root-path': import.meta.dirname,
      'boundaries/elements': [
        { type: 'beyond', pattern: 'idle-game-beyond/src' },
        { type: 'brain-module', pattern: 'idle-game-brain/src' },
        { type: 'events', pattern: 'idle-game-events/src' },
        { type: 'cabins', pattern: 'idle-game-cabins/src' },
        { type: 'game-core', pattern: 'idle-game/src/core' },
        { type: 'game-engines', pattern: 'idle-game/src/engines' },
        { type: 'game-infra', pattern: 'idle-game/src/infra' },
        { type: 'game-meta', pattern: 'idle-game/src/meta' },
        { type: 'game-app', pattern: 'idle-game/src/app' },
        { type: 'web-project', pattern: 'web' },
      ],
      'boundaries/files': [{ pattern: 'idle-game/src/main.ts', category: 'game-bootstrap' }, { pattern: 'idle-game/src/test-setup.ts', category: 'game-test' }],
      'import/resolver': { typescript: { project: './idle-game/tsconfig.json', extensions: ['.ts', '.vue', '.js', '.css'] } },
    },
    rules: {
      'boundaries/dependencies': ['error', { default: 'disallow', policies: [
        { from: { file: { categories: 'game-bootstrap' } }, allow: { to: { element: { type: 'game-app', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: ['game-engines', 'game-infra'] } }, allow: { to: { element: { type: 'game-core', fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'game-meta', fileInternalPath: 'beyond.ts' } }, allow: { to: { element: { type: 'beyond' } } } },
        { from: { element: { type: 'game-meta', fileInternalPath: 'brain.ts' } }, allow: { to: { element: { type: 'brain-module', fileInternalPath: 'logic.ts' } } } },
        { from: { element: { type: 'game-meta', fileInternalPath: 'brain.ts' } }, allow: { to: { element: { type: 'brain-module', fileInternalPath: 'ui.ts' } } } },
        { from: { element: { type: 'game-meta', fileInternalPath: 'events.ts' } }, allow: { to: { element: { type: 'events' } } } },
        { from: { element: { type: 'game-meta' } }, allow: { to: { element: { type: 'cabins', fileInternalPath: 'logic.ts' } } } },
        { from: { element: { type: 'game-app' } }, allow: { to: { element: { type: 'cabins', fileInternalPath: 'ui.ts' } } } },
        { from: { element: { type: 'game-meta' } }, allow: { to: { element: { type: ['game-core', 'game-engines'], fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'game-app' } }, allow: { to: { element: { type: ['game-core', 'game-engines', 'game-infra', 'game-meta'], fileInternalPath: 'index.ts' } } } },
      ] }],
      'boundaries/no-unknown-files': 'error',
    },
  },
  {
    files: ['idle-game/src/{core,engines,meta}/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: ['vue', 'pinia', 'vue-router'],
        patterns: [{ group: ['vue/*', 'pinia/*', 'vue-router/*', '@vue/*', '@supabase/*', '**/web', '**/web/**'], message: 'Pure game layers cannot access UI, Supabase or web.' }],
      }],
      'no-restricted-globals': ['error', ...[
        'window', 'document', 'self', 'globalThis', 'navigator', 'location', 'history', 'screen',
        'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'fetch', 'XMLHttpRequest', 'WebSocket',
        'EventSource', 'HTMLElement', 'Element', 'Node', 'DOMParser', 'MutationObserver',
        'Date', 'performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
        'requestAnimationFrame', 'cancelAnimationFrame',
      ].map(name => ({ name, message: 'Pure game layers receive data and nowMs as arguments.' }))],
    },
  },
  {
    files: ['idle-game-beyond/**/*.{ts,vue}'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] } },
    rules: { 'vue/no-v-html':'error','no-restricted-imports':['error',{patterns:['**/idle-game/src/app/**','**/idle-game/src/app','**/idle-game/src/ui','**/idle-game/src/meta','**/idle-game-cabins','**/idle-game-events','**/idle-game/src/ui/**','**/idle-game/src/meta/**','**/idle-game-cabins/**','**/idle-game-events/**','**/web/**']}] },
  },
  {
    files: ['idle-game-cabins/**/*.{ts,vue}'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] } },
    rules: {
      'vue/no-v-html': 'error',
      'no-restricted-imports': ['error', { patterns: [{group:['**/idle-game/**','**/web/**','**/idle-game-events','**/idle-game-events/**'],message:'Cabins receive game data through their contract.'}] }],
    },
  },
  {
    files:['idle-game-beyond/src/logic.ts'],
    rules:{'no-restricted-globals':['error','window','document','Date','performance','fetch','globalThis','setTimeout']},
  },
  {
    files: ['idle-game-cabins/src/logic.ts'],
    rules: {
      'no-restricted-imports': ['error', {paths:['vue','pinia'],patterns:['**/idle-game/**','**/web/**','**/idle-game-events','**/idle-game-events/**','./ui','./*.vue']}],
      'no-restricted-globals': ['error','window','document','Date','performance','fetch','globalThis','setTimeout'],
    },
  },
  {
    files: ['idle-game-events/**/*.{ts,vue}'],
    rules: {
      'no-restricted-imports': ['error', { paths: ['vue','pinia','vue-router'], patterns: [
        '**/app','**/app/**','**/ui','**/ui.*','**/*.vue','**/web/**',
        '**/idle-game-cabins','**/idle-game-cabins/**',
      ] }],
    },
  },
  {
    files: ['idle-game-events/src/*.ts'], ignores: ['**/*.test.ts'],
    rules: { 'no-restricted-globals': ['error','window','document','Date','performance','fetch','globalThis','setTimeout'] },
  },
  {
    files: ['idle-game-brain/**/*.{ts,vue}'],
    languageOptions: { parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.vue'] } },
    rules: {
      'no-restricted-imports': ['error', {patterns:['**/idle-game/src/app','**/idle-game/src/app/**','**/idle-game/src/meta','**/idle-game/src/meta/**','**/idle-game/src/ui','**/idle-game/src/ui/**','**/idle-game-*','**/idle-game-*/**','**/web/**']}],
      'vue/no-v-html': 'error',
    },
  },
  {
    files: ['idle-game-brain/src/*.ts'],
    rules: {
      'no-restricted-globals': ['error','Date','window','document'],
      'no-restricted-properties': ['error',{object:'Math',property:'random',message:'Use seeded RNG.'}],
    },
  },

)
