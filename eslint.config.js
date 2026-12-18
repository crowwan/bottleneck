import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'playwright-report', 'test-results', 'blob-report']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    rules: {
      // 코드 규칙(any 금지, 타입 단언 금지)을 리뷰가 아니라 린트가 잡는다
      '@typescript-eslint/no-explicit-any': 'error',
      // `as X` 와 `<X>` 단언을 모두 막는다. `as const` 는 이 규칙이 허용한다
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      // `value!` 도 단언이다. 단언 금지가 `!` 로 새지 않게 막는다
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  {
    // 설정 파일과 E2E 는 Node 에서 돈다
    files: ['*.config.{ts,js}', 'e2e/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },
])
