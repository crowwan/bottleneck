// 테스트·측정용 아키텍처. 앱에는 들어가지 않는다
import { createConnection, DEFAULT_DURATION, FIRST_REGION_ID, type Architecture, type RoutingPolicy, type SimElement, type UserLocation } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import type { Outage } from '../sim/failover'
import { createElement, DEFAULT_CLUSTER, seoulOnly } from '../sim/products'

// 기준 예시에서 발생원의 초당 요청 수만 바꾼 것(계산·블록 값 테스트와 카탈로그가 쓴다. 화면 테스트는 슬라이더로 바꾼다)
export function baselineAt(requestsPerSecond: number): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    elements: BASELINE_ARCHITECTURE.elements.map(
      (element): SimElement => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element),
    ),
  }
}

const COLUMN = 200
const ROW = 180

// 요소 30개짜리 아키텍처(갱신 속도·흐르는 점을 재는 데 쓴다, SPEC-002 AC-27).
// 사용자 → ALB → 갈래 넷. 갈래마다 API 서버 → 캐시 → DB, API 서버 → 결제 API, API 서버 ┄▶ 큐 ┄▶ 작업 처리 → 외부 AI API
export function thirtyElements(requestsPerSecond = 2000): Architecture {
  const branches = [0, 1, 2, 3]
  const middle = ((branches.length - 1) * ROW * 2) / 2
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: middle })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  const elements: SimElement[] = [
    { ...user, settings: { ...user.settings, requestsPerSecond } },
    createElement('alb', { id: 'alb', name: 'ALB', x: COLUMN, y: middle }),
  ]
  const connections = []
  for (const branch of branches) {
    const y = branch * ROW * 2
    const id = (name: string) => `${name}${branch + 1}`
    elements.push(
      createElement('eks', { id: id('api'), name: `API 서버 ${branch + 1}`, x: COLUMN * 2, y }),
      createElement('elasticache', { id: id('cache'), name: `캐시 ${branch + 1}`, x: COLUMN * 3, y }),
      createElement('rdsSmall', { id: id('db'), name: `DB ${branch + 1}`, x: COLUMN * 4, y }),
      createElement('externalAi', { id: id('pay'), name: `결제 API ${branch + 1}`, x: COLUMN * 5, y }),
      createElement('sqs', { id: id('queue'), name: `큐 ${branch + 1}`, x: COLUMN * 2, y: y + ROW }),
      createElement('lambda', { id: id('worker'), name: `작업 처리 ${branch + 1}`, x: COLUMN * 3, y: y + ROW }),
      createElement('externalAi', { id: id('ai'), name: `외부 AI API ${branch + 1}`, x: COLUMN * 4, y: y + ROW }),
    )
    connections.push(
      { ...createConnection(id('lb-'), 'alb', id('api')), share: 1 / branches.length },
      createConnection(id('c-cache-'), id('api'), id('cache')),
      createConnection(id('c-db-'), id('cache'), id('db')),
      { ...createConnection(id('c-pay-'), id('api'), id('pay')), share: 0.01 },
      { ...createConnection(id('c-queue-'), id('api'), id('queue')), share: 0.02 },
      createConnection(id('c-worker-'), id('queue'), id('worker')),
      { ...createConnection(id('c-ai-'), id('worker'), id('ai')), timeout: 30 },
    )
  }
  connections.unshift(createConnection('c-user', 'user', 'alb'))
  // 노드 최대는 갈래마다의 기본값 10 을 더한 것(판 4 까지의 파일을 열 때와 같다)
  const cluster = { nodes: { ...DEFAULT_CLUSTER.nodes, max: DEFAULT_CLUSTER.nodes.max * branches.length } }
  return { duration: DEFAULT_DURATION, regions: seoulOnly(cluster), elements, connections }
}

// 노드 30 · 파드 300 의 클러스터(안쪽 화면의 프레임을 재는 데 쓴다, SPEC-017 AC-27).
// 사용자 → ALB → API 파드 210 · 워커 파드 90. 노드 하나에 파드 열이 들고, 트래픽이 서서히 올라 찬 높이가 걸음마다 바뀐다.
// 파드 하나의 동시 처리를 1 로 줄여 ALB 의 한도(초당 5,000) 안에서도 파드가 90% 까지 찬다
export function largeCluster(): Architecture {
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  const deployment = (id: string, name: string, count: number, y: number): SimElement => {
    const element = createElement('eks', { id, name, x: COLUMN * 2, y })
    if (element.kind !== 'compute') throw new Error('EKS 는 컴퓨트다')
    return { ...element, settings: { ...element.settings, count, concurrency: 1, requests: { cpu: 180, memory: 512 } } }
  }
  return {
    duration: DEFAULT_DURATION,
    regions: seoulOnly({ nodes: { ...DEFAULT_CLUSTER.nodes, max: 30 } }),
    elements: [
      { ...user, settings: { requestsPerSecond: 4500, shape: 'ramp', location: 'korea' } },
      createElement('alb', { id: 'alb', name: 'ALB', x: COLUMN, y: 0 }),
      deployment('api', 'API', 210, 0),
      deployment('worker', '워커', 90, ROW),
    ],
    connections: [createConnection('c-user', 'user', 'alb'), { ...createConnection('c-api', 'alb', 'api'), share: 0.7 }, { ...createConnection('c-worker', 'alb', 'worker'), share: 0.3 }],
  }
}

export const SECOND_REGION_ID = 'r1'

// 리전 둘(서울 + 버지니아, SPEC-018)에 같은 구성: 사용자 → ALB → API 서버 → DB. 자리는 "정리"가 리전 하나에 내는 것이고 둘째 리전은 그 아래다.
// 사용자는 저마다 가까운 리전으로 가고, 버지니아의 API 서버만 서울의 DB 도 부른다(리전을 건너는 연결 'c-cross')
export function twoRegions(): Architecture {
  const [{ cluster }] = seoulOnly()
  return {
    duration: DEFAULT_DURATION,
    regions: [...seoulOnly(), { id: SECOND_REGION_ID, code: 'us-east-1', cluster }],
    elements: [...regionRow('seoul', FIRST_REGION_ID, 0), ...regionRow('virginia', SECOND_REGION_ID, 360), userAt('korea', '한국 사용자', 'korea', 300, 0), userAt('us', '미국 사용자', 'usEast', 200, 360)],
    connections: [
      createConnection('c-korea', 'korea', 'seoul-alb'),
      createConnection('c-us', 'us', 'virginia-alb'),
      ...['seoul', 'virginia'].flatMap((id) => [createConnection(`c-${id}-api`, `${id}-alb`, `${id}-api`), createConnection(`c-${id}-db`, `${id}-api`, `${id}-db`)]),
      { ...createConnection('c-cross', 'virginia-api', 'seoul-db'), share: 0.1 },
    ],
  }
}

// 두 리전에 Route 53 으로 나눈 서비스(SPEC-019 "예시 여덟째"의 값): 사용자 둘(한국 초당 300, 미국 동부 초당 200) → Route 53 → 서울과 버지니아의 ALB → API 서버 → DB.
// 지연 기반이면 저마다 곁의 리전으로 간다
export function routedRegions(policy: RoutingPolicy = 'latency'): Architecture {
  const base = twoRegions()
  const dns = createElement('route53', { id: 'dns', name: 'Route 53', x: 220, y: 180 })
  if (dns.kind !== 'dns') throw new Error('Route 53 은 나누는 곳이다')
  return {
    ...base,
    elements: [...base.elements.map((element) => (element.kind === 'source' ? element : { ...element, x: element.x + 260 })), { ...dns, settings: { ...dns.settings, policy } }],
    connections: [
      createConnection('c-korea', 'korea', 'dns'),
      createConnection('c-us', 'us', 'dns'),
      createConnection('c-to-seoul', 'dns', 'seoul-alb'),
      createConnection('c-to-virginia', 'dns', 'virginia-alb'),
      ...base.connections.filter(({ id }) => !['c-korea', 'c-us', 'c-cross'].includes(id)),
    ],
  }
}

// 위의 서비스에서 서울이 60초에 멈춰 끝까지 간다(SPEC-020 "예시 아홉째"의 장애의 값). 기본 상태 확인이면 2:30 에 판정되고 3:30 에 다 넘어간다
export function regionOutage(policy: RoutingPolicy = 'latency', outage: Outage = { start: 60, length: null }): Architecture {
  const base = routedRegions(policy)
  return { ...base, regions: base.regions.map((region) => (region.id === FIRST_REGION_ID ? { ...region, outage } : region)) }
}

function regionRow(id: string, region: string, y: number): SimElement[] {
  return [
    createElement('alb', { id: `${id}-alb`, name: 'ALB', x: 220, y }, region),
    createElement('eks', { id: `${id}-api`, name: 'API 서버', x: 480, y }, region),
    createElement('rdsSmall', { id: `${id}-db`, name: 'DB', x: 740, y }, region),
  ]
}

function userAt(id: string, name: string, location: UserLocation, requestsPerSecond: number, y: number): SimElement {
  const user = createElement('user', { id, name, x: 0, y })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...user, settings: { ...user.settings, requestsPerSecond, location } }
}

// 리전 둘에 요소 스물(SPEC-018 AC-21 의 프레임을 잰다). 리전마다 ALB → API · 관리자 → 캐시 → DB, API ┄▶ 큐 ┄▶ 작업 처리 → 외부 API 이고 Lambda 하나가 더 있다.
// 자리는 어림으로 놓은 두 덩어리다. 틀이 맞는 자리는 "정리"가 낸다
export function twentyInTwoRegions(): Architecture {
  const [{ cluster }] = seoulOnly()
  const rows = [
    { id: 'seoul', region: FIRST_REGION_ID, user: userAt('korea', '한국 사용자', 'korea', 1500, 0), y: 0 },
    { id: 'virginia', region: SECOND_REGION_ID, user: userAt('us', '미국 사용자', 'usEast', 1000, 1000), y: 1000 },
  ]
  return {
    duration: DEFAULT_DURATION,
    regions: [...seoulOnly(), { id: SECOND_REGION_ID, code: 'us-east-1', cluster }],
    elements: rows.flatMap(({ id, region, user, y }) => [
      user,
      createElement('alb', { id: `${id}-alb`, name: 'ALB', x: 220, y }, region),
      createElement('eks', { id: `${id}-api`, name: 'API 서버', x: 480, y }, region),
      createElement('eks', { id: `${id}-admin`, name: '관리자', x: 480, y: y + ROW }, region),
      createElement('eks', { id: `${id}-worker`, name: '작업 처리', x: 480, y: y + ROW * 2 }, region),
      createElement('lambda', { id: `${id}-image`, name: '이미지', x: 480, y: y + ROW * 3 }, region),
      createElement('elasticache', { id: `${id}-cache`, name: '캐시', x: 740, y }, region),
      createElement('rdsSmall', { id: `${id}-db`, name: 'DB', x: 940, y }, region),
      createElement('sqs', { id: `${id}-queue`, name: '큐', x: 220, y: y + ROW * 4 }, region),
      createElement('externalAi', { id: `${id}-ai`, name: '외부 AI API', x: 1200, y }),
    ]),
    connections: rows.flatMap(({ id, user }) => {
      const link = (from: string, to: string, share = 1) => ({ ...createConnection(`${id}-${from}-${to}`, `${id}-${from}`, `${id}-${to}`), share })
      return [
        createConnection(`${id}-user`, user.id, `${id}-alb`),
        link('alb', 'api', 0.8),
        link('alb', 'admin', 0.1),
        link('alb', 'image', 0.1),
        link('api', 'cache'),
        link('cache', 'db'),
        link('admin', 'db'),
        link('api', 'queue', 0.02),
        link('queue', 'worker'),
        link('worker', 'ai'),
      ]
    }),
  }
}

// twoRegions 의 사용자 둘이 Route 53 하나를 지나 두 리전으로 간다
export function splitRegions(): Architecture {
  const two = twoRegions()
  return {
    ...two,
    elements: [...two.elements, createElement('route53', { id: 'dns', name: 'Route 53', x: 0, y: 180 })],
    connections: [
      ...two.connections.filter(({ id }) => id !== 'c-korea' && id !== 'c-us'),
      createConnection('c-korea-dns', 'korea', 'dns'),
      createConnection('c-us-dns', 'us', 'dns'),
      createConnection('c-dns-seoul', 'dns', 'seoul-alb'),
      createConnection('c-dns-virginia', 'dns', 'virginia-alb'),
    ],
  }
}
