// 예시 열과 빈 캔버스 (SPEC-004 "예시 셋", SPEC-005 "예시 넷째", SPEC-008·SPEC-010·SPEC-012 "예시", SPEC-019 "예시 여덟째", SPEC-020 "예시 아홉째", SPEC-024 "예시 열째"). 이름 메뉴가 이 목록을 그대로 보여 주고 연다
// 첫째와 둘째는 캐시만 다르다(같은 제품·같은 설정). 요소는 기준 예시의 윗줄에서 가져와 둘이 어긋나지 않게 한다
// 처음 트래픽은 재서 정했다(examples-run.test.ts). 앞의 셋은 무너지는 곳이 없고, 슬라이더 끝(4배)에서는 무너지는 곳이 생기는 값
import { createConnection, DEFAULT_DURATION, FIRST_REGION_ID, type Architecture, type ClusterSettings, type SimElement, type UserLocation } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { POD_METHOD_DEFAULTS } from './methods'
import { DEFAULT_NAME_LANGUAGE, type NameLanguage } from './names'
import { createElement, DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from './products'
import { DEFAULT_ROLLOUT } from './rollout'

export type ExampleId = 'apiDb' | 'cachedApi' | 'asyncQueue' | 'autoscaleApi' | 'idleWorker' | 'sharedNodes' | 'memoryWorker' | 'twoRegions' | 'regionOutage' | 'rollingUpdate'

export type Example = {
  readonly id: ExampleId
  readonly name: string
  readonly description: string // 한 줄 설명(스펙 표의 문장 그대로)
  readonly architecture: Architecture
}

// 자리는 모두 "정리"(SPEC-016)가 놓는 자리 그대로다(src/edit/tidy.test.ts 가 지킨다). 값을 바꾸면 테스트가 새 자리를 알려 준다

// 기준 예시에서 요소 하나를 자리째 가져온다
function fromBaseline(id: string): SimElement {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (element === undefined) throw new Error(`기준 예시에 ${id} 가 없다`)
  return element
}

// 발생원의 처음 초당 요청 수를 바꾼다
function withTraffic(element: SimElement, requestsPerSecond: number): SimElement {
  return element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element
}

// 사용자 → ALB → API 서버(EKS) → DB(RDS 작게)
// 캐시가 없어 DB 가 모든 요청을 받는다(처리 한도 초당 400). 처음 200 은 사용률 50%, 슬라이더 끝 800 에서 DB 가 먼저 무너진다
const API_DB: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly(),
  elements: [
    withTraffic(fromBaseline('user'), 200),
    fromBaseline('alb'),
    fromBaseline('api'),
    { ...fromBaseline('db'), x: 740 }, // 캐시가 없어 데이터 서브넷의 첫 자리
  ],
  connections: [createConnection('c1', 'user', 'alb'), createConnection('c2', 'alb', 'api'), createConnection('c3', 'api', 'db')],
}

// 사용자 → ALB → API 서버 → 캐시(ElastiCache) → DB. 기준 예시의 윗줄 그대로(처음 500)
// DB 로 가는 것은 적중률 70% 에서 남은 30%: 첫 예시의 끝 800 에서도 DB 는 240(60%)
const CACHED_API: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly(),
  elements: [
    fromBaseline('user'),
    fromBaseline('alb'),
    fromBaseline('api'),
    fromBaseline('cache'),
    fromBaseline('db'),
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
  regions: seoulOnly(),
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 600, shape: 'spike', location: 'korea' },
    },
    fromBaseline('alb'),
    // 제품 기본값에서 파드 3, 자동 확장 켬
    {
      id: 'api',
      name: 'API 서버',
      x: 480,
      y: 0,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 3, autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true } },
    },
    createElement('rdsLarge', { id: 'db', name: 'DB', x: 740, y: 0 }),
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
  regions: seoulOnly(IDLE_WORKER_CLUSTER),
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 300, shape: 'burst', location: 'korea' },
    },
    createElement('eks', { id: 'api', name: 'API 서버', x: 420, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: 180, y: 400 }),
    // 큐 기준의 기본값에서 파드 최대만 8. 0개로 시작한다
    {
      id: 'worker',
      name: '워커',
      x: 420,
      y: 180,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: {
        ...PRODUCTS.eks.settings,
        count: 0,
        autoscale: { ...PRODUCTS.eks.settings.autoscale, ...POD_METHOD_DEFAULTS.queue.values, enabled: true, method: 'queue', max: 8 },
      },
    },
    createElement('rdsLarge', { id: 'db', name: 'DB', x: 680, y: 180 }),
  ],
  connections: [
    createConnection('c1', 'user', 'api'),
    createConnection('c2', 'api', 'queue'),
    createConnection('c3', 'queue', 'worker'),
    createConnection('c4', 'worker', 'db'),
  ],
}

// 사용자(모양 "갑자기") → ALB → api(EKS, 자동 확장 켬) → 큐(SQS) → worker(EKS, 파드 여섯 그대로). SPEC-010 "예시"
// 파드 하나가 초당 133(동시 처리 8 ÷ 자기 일 60ms). api 의 바닥 125 는 파드 둘로 47%, 꼭대기 500 은 여섯이면 63% 다. worker 의 여섯(800)은 끝까지 무너지지 않는다
// api 둘과 worker 여섯이 노드 둘을 꽉 채워, 1:15 에 만든 api 의 파드 넷이 모두 Pending 이다. 2:15 에 노드가 떠 놓이고, 2:45 부터 돌아 따라잡는다
// 원하는 수가 첫 확인에 만들 수 있는 여섯(2 + 4)과 같아 한 번에 다 만든다. 그래서 부르는 노드도 하나이고 장면이 한 번만 지나간다
// 클러스터는 기본값이다: 노드 최대 10 의 마흔 자리에 api 의 파드 최대 30 과 worker 여섯이 다 들어간다
const SHARED_NODES: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly(),
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 500, shape: 'spike', location: 'korea' },
    },
    createElement('alb', { id: 'alb', name: 'ALB', x: 220, y: 0 }),
    {
      id: 'api',
      name: 'api',
      x: 480,
      y: 0,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 2, autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true } },
    },
    createElement('sqs', { id: 'queue', name: '큐', x: 240, y: 400 }),
    {
      id: 'worker',
      name: 'worker',
      x: 480,
      y: 180,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 6 },
    },
  ],
  connections: [
    createConnection('c1', 'user', 'alb'),
    createConnection('c2', 'alb', 'api'),
    createConnection('c3', 'api', 'queue'),
    createConnection('c4', 'queue', 'worker'),
  ],
}

// 사용자(모양 "갑자기") → 접수(Lambda) → 큐(SQS) → 워커(EKS, 큐에 쌓인 것 기준). SPEC-012 "예시"
// 워커의 요청량 250m · 3,072Mi 는 m7g.large 에 둘씩만 놓인다: 메모리로 둘, CPU 로 일곱. r7g.large 면 다섯(메모리로 다섯, CPU 로 일곱)이다
// 파드 하나가 초당 133(동시 처리 8 ÷ 자기 일 60ms). 바닥 250 은 파드 넷으로 47%, 꼭대기 1,000 은 열로 75% 다
// 파드 최소 4 · 최대 10 인 까닭: 바닥에서 노드 둘, 꼭대기에서 노드 다섯을 꽉 채운다. r7g.large 면 하나와 둘이다
// 앞을 Lambda 로 받는 까닭: Deployment 가 워커 하나라 클러스터의 노드가 모두 워커의 것이고, 메모리가 부른 노드 수가 바로 읽힌다
const MEMORY_WORKER: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly(),
  elements: [
    {
      id: 'user',
      name: '사용자',
      x: 0,
      y: 0,
      product: 'user',
      kind: 'source',
      settings: { requestsPerSecond: 1000, shape: 'spike', location: 'korea' },
    },
    createElement('lambda', { id: 'intake', name: '접수', x: 420, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: 180, y: 400 }),
    {
      id: 'worker',
      name: '워커',
      x: 520,
      y: 180,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: {
        ...PRODUCTS.eks.settings,
        count: 4,
        requests: { cpu: 250, memory: 3072 },
        autoscale: { ...PRODUCTS.eks.settings.autoscale, ...POD_METHOD_DEFAULTS.queue.values, enabled: true, method: 'queue', min: 4, max: 10 },
      },
    },
  ],
  connections: [
    createConnection('c1', 'user', 'intake'),
    createConnection('c2', 'intake', 'queue'),
    createConnection('c3', 'queue', 'worker'),
  ],
}

// 사용자 둘 → Route 53(지연 기반) → 서울과 버지니아에 같은 구성(ALB → API 서버(EKS) → DB(RDS 작게)). SPEC-019 "예시 여덟째"
// 처리 한도는 리전마다 DB 초당 400 이다. 지연 기반이면 서울 300(75%) · 버지니아 200(50%)으로 저마다 곁의 리전이 받는다
// 가중치(같은 값)면 250 씩이라 무너지지 않지만 사용자마다 절반이 177ms 를 건넌다. 장애 조치면 500 이 모두 서울로 가 DB 가 넘친다
const VIRGINIA_ID = 'r1'

function regionalUser(id: string, name: string, location: UserLocation, requestsPerSecond: number, y: number): SimElement {
  return { id, name, x: 0, y, product: 'user', kind: 'source', settings: { requestsPerSecond, shape: 'flat', location } }
}

function apiRow(id: string, region: string, y: number): SimElement[] {
  return [
    createElement('alb', { id: `${id}-alb`, name: 'ALB', x: 420, y }, region),
    createElement('eks', { id: `${id}-api`, name: 'API 서버', x: 680, y }, region),
    createElement('rdsSmall', { id: `${id}-db`, name: 'DB', x: 940, y }, region),
  ]
}

const TWO_REGIONS: Architecture = {
  duration: DEFAULT_DURATION,
  regions: [...seoulOnly(), { id: VIRGINIA_ID, code: 'us-east-1', cluster: DEFAULT_CLUSTER }],
  elements: [
    regionalUser('korea', '한국 사용자', 'korea', 300, 100),
    regionalUser('us', '미국 사용자', 'usEast', 200, 280),
    createElement('route53', { id: 'dns', name: 'Route 53', x: 200, y: 180 }),
    ...apiRow('seoul', FIRST_REGION_ID, 0),
    ...apiRow('virginia', VIRGINIA_ID, 360),
  ],
  connections: [
    createConnection('c-korea', 'korea', 'dns'),
    createConnection('c-us', 'us', 'dns'),
    createConnection('c-to-seoul', 'dns', 'seoul-alb'),
    createConnection('c-to-virginia', 'dns', 'virginia-alb'),
    ...['seoul', 'virginia'].flatMap((id) => [createConnection(`c-${id}-api`, `${id}-alb`, `${id}-api`), createConnection(`c-${id}-db`, `${id}-api`, `${id}-db`)]),
  ],
}

// 위의 구성에서 서울이 1:00 에 멈춰 끝까지 간다. SPEC-020 "예시 아홉째". 바꾼 것은 서울의 장애와, 넘어온 트래픽을 받을 버지니아의 값뿐이다
// 상태 확인(30초 × 3번)이 2:30 에 판정하고 3:30 까지 초당 500 이 모두 버지니아로 온다. 간격이 10초면 1:30 과 2:30 이다
// API 서버는 평소의 초당 200 에 맞춘 파드 넷(50%)이라 3:10 에 넘치고, 다섯 · 일곱이 되어 3:50 에 따라잡아 여덟으로 버틴다
// 노드 최소가 2 인 까닭: 늘어날 파드 넷의 자리다. 1 이면 노드가 뜨는 1분을 더 기다리고, 그동안 밀린 것이 한꺼번에 DB 로 가 DB 까지 넘친다
// DB 가 RDS 보통(한도 초당 800)인 까닭: DB 는 저절로 늘지 않는다. 작게(400)면 초당 500 을 못 받아 파드가 늘어도 무너진다. 가장 높은 때가 88% 다
function readyForFailover(element: SimElement): SimElement {
  if (element.id === 'virginia-db') return createElement('rdsMedium', { id: element.id, name: element.name, x: element.x, y: element.y }, VIRGINIA_ID)
  if (element.id !== 'virginia-api' || element.kind !== 'compute' || element.settings.autoscale === null) return element
  return { ...element, settings: { ...element.settings, count: 4, autoscale: { ...element.settings.autoscale, enabled: true, min: 4 } } }
}

const REGION_OUTAGE: Architecture = {
  ...TWO_REGIONS,
  regions: TWO_REGIONS.regions.map((region) =>
    region.id === VIRGINIA_ID ? { ...region, cluster: { nodes: { ...region.cluster.nodes, min: 2 } } } : { ...region, outage: { start: 60, length: null } },
  ),
  elements: TWO_REGIONS.elements.map(readyForFailover),
}

// 사용자 → ALB → API 서버(EKS, 파드 여덟, 1:00 에 배포) → DB(RDS 크게). SPEC-024 "예시 열째"
// 파드 하나가 초당 100(동시 처리 8 ÷ (자기 일 60ms + DB 20ms))이라 여덟이면 800, 배포가 여섯으로 줄이면 600 이다. 650 은 그 사이다: 평소 81%, 배포 중 108%
// 평소가 아슬아슬인 까닭: 여섯이 넘치려면 여덟으로는 75% 를 넘어야 한다(6 ÷ 8). 괜찮음(70% 아래, 초당 560 까지)이면 여섯도 93% 라 넘치지 않는다
// 노드 최소가 3 인 까닭: 여덟이 노드 둘을 채워, 더 띄울 파드의 자리다. 1 이면 노드가 뜨는 1분을 더 기다린다
// DB 가 RDS 크게(한도 초당 1,600)인 까닭: 파드가 돌아온 뒤 밀린 것까지 초당 800 이 DB 로 간다. RDS 보통(800)이면 그때 DB 까지 무너진다
const ROLLING_UPDATE: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly({ nodes: { ...DEFAULT_CLUSTER.nodes, min: 3 } }),
  elements: [
    withTraffic(fromBaseline('user'), 650),
    fromBaseline('alb'),
    // 제품 기본값에서 배포만 켠다
    {
      id: 'api',
      name: 'API 서버',
      x: 480,
      y: 0,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 8, rollout: { ...DEFAULT_ROLLOUT, enabled: true } },
    },
    createElement('rdsLarge', { id: 'db', name: 'DB', x: 740, y: 0 }),
  ],
  connections: [createConnection('c1', 'user', 'alb'), createConnection('c2', 'alb', 'api'), createConnection('c3', 'api', 'db')],
}

// 한국어 이름의 예시. 화면은 examplesIn(언어)로 읽는다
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
  {
    id: 'sharedNodes',
    name: '노드를 나눠 쓰는 API 와 워커',
    description: '자리가 없어 노드를 기다린다',
    architecture: SHARED_NODES,
  },
  {
    id: 'memoryWorker',
    name: '메모리가 먼저 차는 워커',
    description: 'CPU 는 남는데 노드가 는다',
    architecture: MEMORY_WORKER,
  },
  {
    id: 'twoRegions',
    name: '두 리전에 나눈 서비스',
    description: '가중치 · 장애 조치로 바꿔 본다',
    architecture: TWO_REGIONS,
  },
  {
    id: 'regionOutage',
    name: '리전 하나가 죽는 서비스',
    description: '간격을 10초로 바꿔 다시 돌린다',
    architecture: REGION_OUTAGE,
  },
  {
    id: 'rollingUpdate',
    name: '배포하는 동안의 서비스',
    description: 'maxUnavailable 을 0% 로 바꿔 다시 돌린다',
    architecture: ROLLING_UPDATE,
  },
]

// 예시의 영어 이름과 설명(SPEC-021)
const ENGLISH_EXAMPLES: Readonly<Record<ExampleId, Pick<Example, 'name' | 'description'>>> = {
  apiDb: { name: 'API server + DB', description: 'The simplest setup. The DB fills up first' },
  cachedApi: { name: 'API with a cache', description: 'A cache cuts the load on the DB' },
  asyncQueue: { name: 'Async jobs behind a queue', description: 'A slow external API behind a queue' },
  autoscaleApi: { name: 'Autoscaling API', description: 'Falls behind a spike while scaling up' },
  idleWorker: { name: 'Worker that scales from zero', description: 'Wakes on a backlog, rests when it clears' },
  sharedNodes: { name: 'API and worker sharing nodes', description: 'No room left, so pods wait for a node' },
  memoryWorker: { name: 'Worker that runs out of memory first', description: 'Nodes are added with CPU to spare' },
  twoRegions: { name: 'Service across two regions', description: 'Try weighted and failover routing' },
  regionOutage: { name: 'Service that loses a region', description: 'Set the interval to 10 s and run it again' },
  rollingUpdate: { name: 'Service during a rollout', description: 'Set maxUnavailable to 0% and run it again' },
}

// 예시 안의 요소의 영어 이름. 여기 없는 이름(ALB · DB · api · Route 53)은 두 언어가 같다
const ENGLISH_ELEMENTS: ReadonlyMap<string, string> = new Map([
  ['사용자', 'Users'],
  ['한국 사용자', 'Users in Korea'],
  ['미국 사용자', 'Users in the US'],
  ['API 서버', 'API server'],
  ['접수', 'Intake'],
  ['캐시', 'Cache'],
  ['큐', 'Queue'],
  ['워커', 'Worker'],
  ['작업 처리', 'Job worker'],
  ['외부 AI API', 'External AI API'],
])

// 이름만 다르다: id · 자리 · 설정값은 한국어 예시의 것 그대로라 계산의 결과가 같다
function inEnglish(example: Example): Example {
  const elements = example.architecture.elements.map((element) => ({ ...element, name: ENGLISH_ELEMENTS.get(element.name) ?? element.name }))
  return { ...example, ...ENGLISH_EXAMPLES[example.id], architecture: { ...example.architecture, elements } }
}

const EXAMPLES_IN: Readonly<Record<NameLanguage, readonly Example[]>> = { ko: EXAMPLES, en: EXAMPLES.map(inEnglish) }

// 그 언어의 이름으로 된 예시. 부를 때마다 같은 객체다
export function examplesIn(language: NameLanguage): readonly Example[] {
  return EXAMPLES_IN[language]
}

export function exampleById(id: ExampleId, language: NameLanguage = DEFAULT_NAME_LANGUAGE): Example {
  const found = examplesIn(language).find((example) => example.id === id)
  if (found === undefined) throw new Error(`예시 ${id} 가 없다`)
  return found
}

// 빈 캔버스: 요소가 하나도 없는 문서
export const BLANK_NAMES: Readonly<Record<NameLanguage, string>> = { ko: '이름 없는 아키텍처', en: 'Untitled architecture' }
export const BLANK_ARCHITECTURE: Architecture = { duration: DEFAULT_DURATION, regions: seoulOnly(), elements: [], connections: [] }
