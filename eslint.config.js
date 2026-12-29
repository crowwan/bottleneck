import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// 계산 모듈(src/sim)·고치는 명령(src/edit)·문서와 저장 규칙(src/workspace)은 화면도 브라우저도 모른다
// (ADR 001, SPEC-003·SPEC-004 기술 메모). 저장소·타이머는 넣어 받는다. 그래프의 기록과 그릴 값(src/graph/history*·graphView*, SPEC-005)과
// 클러스터 칸의 그릴 값(src/cluster/clusterView*·clusterText*, SPEC-006), 새로운 기능의 글·버전·본 버전(src/release/notes*·version*·seen*, SPEC-007),
// 알아보기의 글과 가리키기(src/learn/entries*·entryOf*, SPEC-011),
// 클러스터 안의 자리와 등각(src/inside 의 .ts, SPEC-017), 구성도 틀의 네모와 선이 닿는 자리(src/frames, SPEC-016), 언어 저장소와 사전(src/language, SPEC-021), Events 의 이름·줄·저장소(src/events/names*·lines*·eventsStore*, SPEC-023)도 같다
const SIM_RULE_MESSAGE = 'src/sim·src/edit·src/workspace·src/graph/history·graphView·src/cluster/clusterView·clusterText·src/release/notes·version·seen·src/learn/entries·entryOf·src/frames·src/inside·src/language·src/events/names·lines·eventsStore·eventsText 의 .ts 는 화면과 떨어진 순수 TypeScript 다 (ADR 001). 화면 쪽에서 결과를 받아 쓴다'

// 계산·편집·문서와 편집이 쓰는 틀의 네모(src/frames), Events 의 글자(쿠버네티스의 영어 그대로, SPEC-023)는 언어도 모른다: 같은 입력이면 언어와 상관없이 같은 결과다(SPEC-021 기술 메모). 이름이 필요하면 언어를 인자로 받는다
const LANGUAGE_RULE_MESSAGE = 'src/sim·src/edit·src/workspace·src/frames·src/events/names·lines·eventsStore 는 언어 저장소와 사전(src/language)을 읽지 않는다 (SPEC-021). 언어가 필요하면 인자로 받는다'

const SCREEN_IMPORTS = {
  paths: [
    { name: 'react', message: SIM_RULE_MESSAGE },
    { name: 'react-dom', message: SIM_RULE_MESSAGE },
  ],
  patterns: [{ group: ['react/*', 'react-dom/*', '@xyflow/*'], message: SIM_RULE_MESSAGE }],
}

// 브라우저에만 있는 전역(window, document, localStorage …). Math·Date 같은 언어 기본 전역은 뺀다
const browserOnlyGlobals = Object.keys(globals.browser).filter((name) => !(name in globals.builtin))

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
    // TS 파일은 no-undef 가 꺼져 있어 globals 설정으로는 브라우저 전역을 막지 못한다 → 이름으로 막는다
    files: ['src/sim/**/*.{ts,tsx}', 'src/edit/**/*.{ts,tsx}', 'src/workspace/**/*.{ts,tsx}', 'src/graph/history*.ts', 'src/graph/graphView*.ts', 'src/cluster/clusterView*.ts', 'src/cluster/clusterText*.ts', 'src/release/notes*.ts', 'src/release/version*.ts', 'src/release/seen*.ts', 'src/learn/entries*.ts', 'src/learn/entryOf*.ts', 'src/inside/*.ts', 'src/frames/**/*.{ts,tsx}', 'src/language/language*.ts', 'src/language/firstLanguage*.ts', 'src/language/words/**/*.ts', 'src/events/names*.ts', 'src/events/lines*.ts', 'src/events/eventsStore*.ts', 'src/events/eventsText*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        SCREEN_IMPORTS,
      ],
      'no-restricted-globals': [
        'error',
        ...browserOnlyGlobals.map((name) => ({ name, message: SIM_RULE_MESSAGE })),
      ],
    },
  },
  {
    // 같은 규칙을 다시 적으면 앞의 것을 통째로 갈음하므로 화면 쪽 불러오기도 같이 막는다
    files: ['src/sim/**/*.{ts,tsx}', 'src/edit/**/*.{ts,tsx}', 'src/workspace/**/*.{ts,tsx}', 'src/frames/**/*.{ts,tsx}', 'src/events/names*.ts', 'src/events/lines*.ts', 'src/events/eventsStore*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { ...SCREEN_IMPORTS, patterns: [...SCREEN_IMPORTS.patterns, { group: ['**/language/**'], message: LANGUAGE_RULE_MESSAGE }] },
      ],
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
