// 예시 셋과 빈 캔버스 (SPEC-004 "예시 셋"). 이름 메뉴가 이 목록을 그대로 보여 주고 연다
// 첫째와 둘째는 캐시만 다르다(같은 제품·같은 설정). 요소는 기준 예시의 윗줄에서 가져와 둘이 어긋나지 않게 한다
// 처음 트래픽은 재서 정했다(examples-run.test.ts): 무너지는 곳이 없고, 슬라이더 끝(4배)에서는 무너지는 곳이 생기는 값
import { createConnection, DEFAULT_DURATION, type Architecture, type SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'

export type ExampleId = 'apiDb' | 'cachedApi' | 'asyncQueue'

export type Example = {
  readonly id: ExampleId
  readonly name: string
  readonly description: string // 한 줄 설명(스펙 표의 문장 그대로)
  readonly architecture: Architecture
}

const COLUMN = 200 // 기준 예시의 가로 간격

// 기준 예시에서 요소 하나를 가져와 윗줄 왼쪽에서 column 번째 칸에 놓는다
function fromBaseline(id: string, column: number): SimElement {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (element === undefined) throw new Error(`기준 예시에 ${id} 가 없다`)
  return { ...element, x: COLUMN * column, y: 0 }
}

// 발생원의 처음 초당 요청 수를 바꾼다
function withTraffic(element: SimElement, requestsPerSecond: number): SimElement {
  return element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element
}

// 사용자 → ALB → API 서버(EKS) → DB(RDS 작게)
// 캐시가 없어 DB 가 모든 요청을 받는다(처리 한도 초당 400). 처음 200 은 사용률 50%, 슬라이더 끝 800 에서 DB 가 먼저 무너진다
const API_DB: Architecture = {
  duration: DEFAULT_DURATION,
  elements: [
    withTraffic(fromBaseline('user', 0), 200),
    fromBaseline('alb', 1),
    fromBaseline('api', 2),
    fromBaseline('db', 3),
  ],
  connections: [createConnection('c1', 'user', 'alb'), createConnection('c2', 'alb', 'api'), createConnection('c3', 'api', 'db')],
}

// 사용자 → ALB → API 서버 → 캐시(ElastiCache) → DB. 기준 예시의 윗줄 그대로(처음 500)
// DB 로 가는 것은 적중률 70% 에서 남은 30%: 첫 예시의 끝 800 에서도 DB 는 240(60%)
const CACHED_API: Architecture = {
  duration: DEFAULT_DURATION,
  elements: [
    fromBaseline('user', 0),
    fromBaseline('alb', 1),
    fromBaseline('api', 2),
    fromBaseline('cache', 3),
    fromBaseline('db', 4),
  ],
  connections: [
    createConnection('c1', 'user', 'alb'),
    createConnection('c2', 'alb', 'api'),
    createConnection('c3', 'api', 'cache'),
    createConnection('c4', 'cache', 'db'),
  ],
}

export const EXAMPLES: readonly Example[] = [
  { id: 'apiDb', name: 'API 서버 + DB', description: '가장 단순한 구성. DB 가 먼저 찬다', architecture: API_DB },
  { id: 'cachedApi', name: '캐시를 둔 API', description: '캐시가 DB 로 가는 양을 줄인다', architecture: CACHED_API },
  {
    id: 'asyncQueue',
    name: '큐로 나눈 비동기 작업',
    description: '느린 외부 API 를 큐 뒤로',
    architecture: BASELINE_ARCHITECTURE,
  },
]

export function exampleById(id: ExampleId): Example {
  const found = EXAMPLES.find((example) => example.id === id)
  if (found === undefined) throw new Error(`예시 ${id} 가 없다`)
  return found
}

// 빈 캔버스: 요소가 하나도 없는 문서
export const BLANK_NAME = '이름 없는 아키텍처'
export const BLANK_ARCHITECTURE: Architecture = { duration: DEFAULT_DURATION, elements: [], connections: [] }
