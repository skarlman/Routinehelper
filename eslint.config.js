// @ts-check
import js from '@eslint/js'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import noUnsanitized from 'eslint-plugin-no-unsanitized'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

// ---- Security rules (OWASP A05 Injection, A08 integrity). Shared so overrides can extend them.
const xssSyntax = [
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: 'XSS sink (OWASP A05). Render text with React instead.',
  },
]
const storageMessage = 'Only the storage port (src/ports/storage*) may touch Web Storage.'
const storageGlobals = [
  { name: 'localStorage', message: storageMessage },
  { name: 'sessionStorage', message: storageMessage },
]
const storageProperties = ['window', 'globalThis', 'self'].flatMap((object) => [
  { object, property: 'localStorage', message: storageMessage },
  { object, property: 'sessionStorage', message: storageMessage },
])

export default defineConfig([
  globalIgnores([
    'dist',
    'dist-preview',
    'dist-pages',
    'dev-dist',
    'coverage',
    'playwright-report',
    'test-results',
    '.playwright-mcp',
  ]),

  // ---- All TypeScript: strict type-checked rules + React + a11y + security.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { 'no-unsanitized': noUnsanitized },
    rules: {
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-unsanitized/method': 'error',
      'no-unsanitized/property': 'error',
      'no-restricted-syntax': ['error', ...xssSyntax],
      'no-restricted-globals': ['error', ...storageGlobals],
      'no-restricted-properties': ['error', ...storageProperties],
      // OWASP A09: no stray logging of user data. warn/error are allowed for real failures.
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },

  // ---- The storage port is the only code allowed to touch Web Storage.
  {
    files: ['src/ports/storage*.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },

  // ---- Domain = pure functions: no React, no UI, no DOM, no system clock (inject the Clock port).
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react/*', 'react-dom', 'react-dom/*', '@/ui', '@/ui/*'],
              message: 'src/domain is pure logic: no React or UI imports.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...storageGlobals,
        ...['window', 'document', 'navigator', 'location'].map((name) => ({
          name,
          message: 'src/domain is pure logic: no DOM. Pass values in or use a port.',
        })),
      ],
      'no-restricted-syntax': [
        'error',
        ...xssSyntax,
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Inject the clock: no `new Date()` in src/domain.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Inject the clock: no `Date.now()` in src/domain.',
        },
      ],
    },
  },

  // ---- shadcn primitives export variants next to components.
  {
    files: ['src/ui/primitives/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },

  // ---- Tests: mocks are often passed unbound to expect().
  {
    files: ['**/*.test.{ts,tsx}', 'src/test/**'],
    rules: { '@typescript-eslint/unbound-method': 'off' },
  },

  // ---- Node-side config and e2e tests (e2e may seed storage through the page).
  {
    files: ['vite.config.ts', 'playwright.config.ts', 'e2e/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },

  // ---- Maintenance scripts run by hand in Node: they report progress on the console.
  {
    files: ['scripts/**/*.ts'],
    languageOptions: { globals: globals.node },
    rules: {
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
      'no-console': 'off',
    },
  },

  // ---- Plain JS config files (this file): no type information.
  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
])
