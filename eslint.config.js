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
        // One public cross-module dependency for quick expense entry on Today.
        { from: { element: { type: 'module', captured: { module: 'today' } } }, allow: { to: { element: { type: 'module', captured: { module: 'money' }, fileInternalPath: 'index.ts' } } } },
        { from: { element: { type: 'api' } }, allow: { to: { element: { type: 'shared', fileInternalPath: 'index.ts' } } } },
      ] }],
      'boundaries/no-unknown-files': 'error',
    },
  },
  {
    files: ['web/src/**/*.{ts,vue}'], ignores: ['web/src/api/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [{ group: ['@supabase/*'], message: 'Supabase belongs exclusively to src/api; use its public index.ts.' }] }] },
  },
)
