import type { ConnectionMode, Kind } from '../sim/architecture'

// 종류의 화면 이름. 종류 목록(KINDS, Kind)은 계산 쪽(src/sim/architecture.ts)이 기준이다
export const KIND_LABELS: Record<Kind, string> = {
  source: '발생원',
  loadBalancer: '로드 밸런서',
  compute: '컴퓨트',
  queue: '큐',
  cache: '캐시',
  db: 'DB',
  externalApi: '외부 API',
}

// 요소의 상태(GLOSSARY): 괜찮음 · 아슬아슬 · 무너짐(원인) · 따라 무너짐
export type ElementState = 'ok' | 'warn' | 'down' | 'follow'

// 배지 글자를 따로 주지 않았을 때의 상태 이름
export const STATE_LABELS: Record<ElementState, string> = {
  ok: '괜찮음',
  warn: '아슬아슬',
  down: '무너짐',
  follow: '따라 무너짐',
}

// 연결 방식의 화면 이름(GLOSSARY). src/sim 은 방식의 코드만 안다. 연결 선의 이름과 설정 패널의 연결 머리가 쓴다
export const MODE_LABELS: Record<ConnectionMode, string> = { call: '호출', enqueue: '넣기', dequeue: '꺼내기' }
