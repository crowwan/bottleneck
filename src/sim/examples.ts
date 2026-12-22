// 예시 다섯과 빈 캔버스 (SPEC-004 "예시 셋", SPEC-005 "예시 넷째", SPEC-008 "예시"). 이름 메뉴가 이 목록을 그대로 보여 주고 연다
// 첫째와 둘째는 캐시만 다르다(같은 제품·같은 설정). 요소는 기준 예시의 윗줄에서 가져와 둘이 어긋나지 않게 한다
// 처음 트래픽은 재서 정했다(examples-run.test.ts). 앞의 셋은 무너지는 곳이 없고, 슬라이더 끝(4배)에서는 무너지는 곳이 생기는 값
import { createConnection, DEFAULT_DURATION, type Architecture, type ClusterSettings, type SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { POD_METHOD_DEFAULTS } from './methods'
import { createElement, DEFAULT_CLUSTER, PRODUCTS } from './products'

export type ExampleId = 'apiDb' | 'cachedApi' | 'asyncQueue' | 'autoscaleApi' | 'idleWorker'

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
  cluster: DEFAULT_CLUSTER,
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
  cluster: DEFAULT_CLUSTER,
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

// 사용자(모양 "갑자기") → ALB → API 서버(EKS, 자동 확장 켬) → DB(RDS 크게). SPEC-005 "예시 넷째", SPEC-006 "예시 자동 확장하는 API", 지금의 숫자는 SPEC-008 "예시"
// 파드 하나가 초당 100(동시 처리 8 ÷ (자기 일 60ms + DB 20ms)). 바닥 150 은 파드 셋으로 50%, 꼭대기 600 은 여섯부터 따라잡는다
// 1:00 에 뛰어, 두 배까지 늘린 파드가 노드를 기다리다가 2:45 에 여덟이 되어 따라잡는다. 4:00 에 내린 뒤 줄이기 전 기다림(300초)이 지나야 줄어든다
// DB 가 RDS 크게(처리 한도 초당 1,600)인 까닭: 파드 넷이 한꺼번에 들어온 2:45 부터 6초 동안 밀린 것까지 초당 800 이 DB 로 간다
// RDS 보통(800)이면 그 6초에 무너진다. 크게면 그때 50%, 꼭대기에서 37.5% 다
const AUTOSCALE_API: Architecture = {
  duration: DEFAULT_DURATION,
  cluster: DEFAULT_CLUSTER,
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 600, shape: 'spike' },
    },
    fromBaseline('alb', 1),
    // 제품 기본값에서 파드 3, 자동 확장 켬
    {
      id: 'api',
      name: 'API 서버',
      x: COLUMN * 2,
      y: 0,
      product: 'eks',
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 3, autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true } },
    },
    createElement('rdsLarge', { id: 'db', name: 'DB', x: COLUMN * 3, y: 0 }),
  ],
  connections: [createConnection('c1', 'user', 'alb'), createConnection('c2', 'alb', 'api'), createConnection('c3', 'api', 'db')],
}

// 사용자(모양 "몰아서") → API 서버(EKS) → 큐(SQS) → 워커(EKS, 큐에 쌓인 것 기준, 파드 최소 0) → DB(RDS 크게). SPEC-008 "예시"
// 1:00~3:00 에만 초당 300 이 온다. 그 앞뒤로 워커는 파드 0개로 쉰다. 쌓이면 1:30 에 하나가 깨어나 2:00 부터 비우고, 3:28 에 다 비운다
// 파드 최대가 8 인 까닭: 노드 둘(하나에 넷)을 꽉 채운 수다. 기본값 30 이면 대부분 큐가 빈 뒤에 떠, 깨어난 몇 개가 비웠는지 읽히지 않는다
// 워커 파드 하나가 초당 100(동시 처리 8 ÷ (자기 일 60ms + DB 20ms))이라 여덟이면 800 이 DB 로 간다. RDS 보통(800)이면 100% 라 크게(1,600)다
// 두 EKS 가 한 클러스터를 나눠 쓴다(SPEC-010 "예시"). 노드 최대는 합치는 규칙대로 더한 20
// 노드 최소가 3 인 까닭: API 서버의 파드 여덟이 노드 둘을 채운다. 1 이면 깨어난 워커가 놓일 자리가 없어 노드가 뜨는 1분을 더 기다린다(2:00 이 아니라 3:00 부터 비운다)
const IDLE_WORKER_CLUSTER: ClusterSettings = { nodes: { ...DEFAULT_CLUSTER.nodes, min: 3, max: 20 } }
const IDLE_WORKER: Architecture = {
  duration: DEFAULT_DURATION,
  cluster: IDLE_WORKER_CLUSTER,
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 300, shape: 'burst' },
    },
    createElement('eks', { id: 'api', name: 'API 서버', x: COLUMN, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: COLUMN * 2, y: 0 }),
    // 큐 기준의 기본값에서 파드 최대만 8. 0개로 시작한다
    {
      id: 'worker',
      name: '워커',
      x: COLUMN * 3,
      y: 0,
      product: 'eks',
      kind: 'compute',
      settings: {
        ...PRODUCTS.eks.settings,
        count: 0,
        autoscale: { ...PRODUCTS.eks.settings.autoscale, ...POD_METHOD_DEFAULTS.queue.values, enabled: true, method: 'queue', max: 8 },
      },
    },
    createElement('rdsLarge', { id: 'db', name: 'DB', x: COLUMN * 4, y: 0 }),
  ],
  connections: [
    createConnection('c1', 'user', 'api'),
    createConnection('c2', 'api', 'queue'),
    createConnection('c3', 'queue', 'worker'),
    createConnection('c4', 'worker', 'db'),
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
  {
    id: 'autoscaleApi',
    name: '자동 확장하는 API',
    description: '몰리면 늘어나는 동안 밀린다',
    architecture: AUTOSCALE_API,
  },
  {
    id: 'idleWorker',
    name: '쉬다가 깨어나는 워커',
    description: '쌓이면 깨어나고 비우면 쉰다',
    architecture: IDLE_WORKER,
  },
]

export function exampleById(id: ExampleId): Example {
  const found = EXAMPLES.find((example) => example.id === id)
  if (found === undefined) throw new Error(`예시 ${id} 가 없다`)
  return found
}

// 빈 캔버스: 요소가 하나도 없는 문서
export const BLANK_NAME = '이름 없는 아키텍처'
export const BLANK_ARCHITECTURE: Architecture = { duration: DEFAULT_DURATION, cluster: DEFAULT_CLUSTER, elements: [], connections: [] }
