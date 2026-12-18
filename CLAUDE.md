# bottleneck

인프라 요소를 놓고 잇고, 가상 트래픽과 설정을 바꾸면 요청 흐름과 먼저 무너지는 곳이 실시간으로 보이는 웹 플레이그라운드.

출발점: `docs/ideas/infra-playground.md` (결정 14개, 시안 1판 계산 방식). 용어: `GLOSSARY.md`.

## 개발 규칙

개인 프로젝트 공용 규칙(`~/Works/personal/_playbook/PLAYBOOK.md`)을 따른다.

- 기획: `docs/prd.md`, `docs/specs/SPEC-*.md` — 스펙이 동작의 기준. 구현 중 동작이 바뀌면 스펙부터 고친다.
- 작업: GitHub Issues + Projects. 이슈는 approved 스펙에서만 만든다 (`/spec-issues`).
- 브랜치 `<종류>/<이슈번호>-<이름>`, 커밋 `feat: 한글 메시지 (#12)`, PR 로만 머지 (squash).
- 테스트: 스펙 ID 를 테스트 묶음 이름에, AC 내용을 테스트 이름에 한글로.
- 릴리스: `/release v0.x`

## 현재 상태

- 마일스톤: v0.1
- 진행 중 스펙: SPEC-001 흐름 계산 (`docs/specs/SPEC-001-flow-model.md`, 초안 — 스펙 리뷰함에서 승인 대기)
- 겉모습: 시안 2판(https://claude.ai/artifact/WCvmWFWE6XaXZL59ewNiYv, 소스 `docs/sian/look-v2.html`, 고른 값은 db `picks/look-v2`)에서 고르는 중. 2026-12-18 의견: 가 + 다 조합(라) — 요소는 그림, 이름 글자 없이, 지표는 블록 안에, 나머지는 올리면 포인터 옆에. `docs/design.md` 는 고른 뒤 채운다
- Projects 보드: 12 (https://github.com/users/crowwan/projects/12)
- 앱 뼈대(빈 화면, 린트, Vitest·Playwright, CI)는 #1 에서 세웠다. 기능은 아직 없다

## 스택

- Vite + React + TypeScript, 서버 없음. 캔버스는 React Flow, 계산은 `src/sim` 의 순수 TypeScript (`docs/decisions/001-stack.md`)
- Node 24, npm. 개발 서버 7840, 미리 보기 7841, 둘 다 `strictPort` 라 포트가 차 있으면 다른 포트로 넘어가지 않고 실패한다 (3000 은 쓰지 않는다). 워크트리를 여럿 띄울 때만 `BOTTLENECK_DEV_PORT`·`BOTTLENECK_PREVIEW_PORT` 로 바꾼다
- 린트(`eslint.config.js`)가 코드 규칙을 잡는다
  - `any` 금지(`no-explicit-any`), 타입 단언 금지(`consistent-type-assertions` never, `no-non-null-assertion`). `as const` 는 허용
  - `src/sim/` 안에서는 `react`·`react-dom`·`@xyflow/*` 불러오기(`no-restricted-imports`)와 `window`·`document` 같은 브라우저 전역(`no-restricted-globals`)이 실패한다. 계산 모듈 테스트는 `// @vitest-environment node` 로 DOM 없이 돌린다
- 테스트: Vitest + Testing Library(`src/**/*.test.{ts,tsx}`), Playwright chromium(`e2e/`, 빌드한 뒤 미리 보기 7841 에서)

## 실행

```bash
npm install
npx playwright install --only-shell chromium   # 처음 한 번, E2E 용 브라우저

npm run dev        # 개발 서버 http://localhost:7840
npm run lint       # ESLint
npm run typecheck  # tsc -b
npm test           # Vitest (단위·컴포넌트)
npm run build      # tsc -b && vite build → dist/
npm run preview    # 빌드 결과 http://localhost:7841
npm run test:e2e   # Playwright: 빌드 → 미리 보기 7841 을 띄워 확인
```

CI(`.github/workflows/ci.yml`)는 PR 과 main 푸시마다 린트 → 타입 검사 → 테스트 → 빌드 → E2E 를 같은 명령으로 돌린다.

## 폴더 구조

```
src/
  main.tsx        진입점 (#root 에 App 을 그린다)
  App.tsx         첫 화면
  base.css        기본 스타일 (지금은 시스템 글꼴만, 겉모습은 디자인 바탕 이슈에서)
  sim/            계산 모듈. 순수 TypeScript, React·브라우저 API 를 모른다 (ADR 001, 린트로 막음)
  test/setup.ts   Vitest 준비 (jest-dom 매처, 테스트마다 정리)
e2e/              Playwright 테스트
docs/             PRD, 스펙, 결정(ADR), 디자인, QA 체크리스트, 아이디어
dev/              작업 계획 문서
```
