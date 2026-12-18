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
- 진행 중 스펙: SPEC-001 흐름 계산 (초안)
- 겉모습: 시안 2판에서 고르는 중 (`docs/design.md` 는 고른 뒤 채운다)
- Projects 보드: 12 (https://github.com/users/crowwan/projects/12)

## 스택

- Vite + React + TypeScript, 서버 없음. 캔버스는 React Flow, 계산은 `src/sim` 의 순수 TypeScript (`docs/decisions/001-stack.md`)
- Node 24, npm. 개발 서버 7840, 미리 보기 7841 (3000 은 쓰지 않는다)

## 실행

```bash
# 빌드 / 테스트 / 실행 명령
```

## 폴더 구조

```
```
