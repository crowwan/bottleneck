// 요소의 종류. 동작은 종류가 정한다(GLOSSARY). 이름은 저장 형식과 같다(SPEC-001 저장 형식)
export const KINDS = ['source', 'loadBalancer', 'compute', 'queue', 'cache', 'db', 'externalApi'] as const

export type Kind = (typeof KINDS)[number]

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
