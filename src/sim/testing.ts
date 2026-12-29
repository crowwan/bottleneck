// 테스트에 쓸 작은 아키텍처를 만들고 돌리는 도우미. 계산 테스트 여럿이 같이 쓴다
// 값은 제품 기본값에서 필요한 것만 바꾼다
import {
  createConnection,
  FIRST_REGION_ID,
  firstRegionOf,
  isInRegion,
  type Architecture,
  type CacheSettings,
  type ClusterSettings,
  type ComputeSettings,
  type Connection,
  type DbSettings,
  type DnsSettings,
  type ExternalApiSettings,
  type LoadShape,
  type NodeSettings,
  type PodRequests,
  type QueueSettings,
  type SimElement,
} from './architecture'
import type { ClusterResult } from './cluster'
import { INSTANCES } from './instances'
import { createElement, DEFAULT_CLUSTER, type ProductId } from './products'
import { createState, step, STEP_SECONDS, type ElementResult, type SimResult, type SimState } from './step'

function place(id: string) {
  return { id, name: id, x: 0, y: 0 }
}

export function source(id: string, requestsPerSecond: number, shape: LoadShape = 'flat'): SimElement {
  const element = createElement('user', place(id))
  if (element.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...element, settings: { ...element.settings, requestsPerSecond, shape } }
}

export function loadBalancer(id: string, limit: number): SimElement {
  const element = createElement('alb', place(id))
  if (element.kind !== 'loadBalancer') throw new Error('ALB 는 로드 밸런서다')
  return { ...element, settings: { limit } }
}

export function compute(id: string, settings: Partial<ComputeSettings> = {}, product: ProductId = 'eks'): SimElement {
  const element = createElement(product, place(id))
  if (element.kind !== 'compute') throw new Error(`${product} 는 컴퓨트다`)
  return { ...element, settings: { ...element.settings, ...settings } }
}

export function cache(id: string, settings: Partial<CacheSettings> = {}): SimElement {
  const element = createElement('elasticache', place(id))
  if (element.kind !== 'cache') throw new Error('ElastiCache 는 캐시다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

export function db(id: string, settings: Partial<DbSettings> = {}, product: ProductId = 'rdsSmall'): SimElement {
  const element = createElement(product, place(id))
  if (element.kind !== 'db') throw new Error(`${product} 는 DB 다`)
  return { ...element, settings: { ...element.settings, ...settings } }
}

export function externalApi(id: string, settings: Partial<ExternalApiSettings> = {}): SimElement {
  const element = createElement('externalAi', place(id))
  if (element.kind !== 'externalApi') throw new Error('외부 AI API 는 외부 API 다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

export function queue(id: string, settings: Partial<QueueSettings> = {}): SimElement {
  const element = createElement('sqs', place(id))
  if (element.kind !== 'queue') throw new Error('SQS 는 큐다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

export function dns(id: string, settings: Partial<DnsSettings> = {}): SimElement {
  const element = createElement('route53', place(id))
  if (element.kind !== 'dns') throw new Error('Route 53 은 나누는 곳이다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

// 그 리전(id)에 든 요소
export function inRegion(region: string, element: SimElement): SimElement {
  if (!isInRegion(element)) throw new Error(`${element.id} 는 틀 밖의 것이다`)
  return { ...element, region }
}

export function connect(
  from: string,
  to: string,
  values: Partial<Omit<Connection, 'id' | 'from' | 'to'>> = {},
): Connection {
  return { ...createConnection(`${from}-${to}`, from, to), ...values }
}

// 파드의 한살이(SPEC-022) 전의 값: 뜨면 바로 받고, 없애면 그 걸음에 사라진다. 파드의 한살이를 보지 않는 테스트가 자동 확장의 기본값에 덮어쓴다
export const OLD_LIFECYCLE = { startupTime: 30, readyTime: 0, terminationTime: 0 } as const

// 처리 한도 초당 100 인 컴퓨트: 1 × 10 ÷ 0.1초
export const HUNDRED = { count: 1, concurrency: 10, workTime: 0.1 }

// 한도가 넉넉한 컴퓨트: 100 × 10 ÷ 0.01초 = 초당 100,000 (호출 시간이 더해져도 충분하다)
// 파드 100 이 다 놓이려면 노드 최대가 25 이상이어야 한다(기본값 10 으로는 40 까지라 나머지가 자리 없음이 된다, SPEC-006). ROOMY_CLUSTER 와 같이 쓴다
export const LARGE = { count: 100, concurrency: 10, workTime: 0.01 }

// 노드가 모자라지 않는 클러스터(파드 400 까지). 파드·노드를 보지 않는 테스트가 쓴다
export const ROOMY_CLUSTER = clusterWith({ max: 100 })

// 기본값에서 노드 설정 몇 개만 바꾼 클러스터
export function clusterWith(nodes: Partial<NodeSettings>): ClusterSettings {
  return { nodes: { ...DEFAULT_CLUSTER.nodes, ...nodes } }
}

// 첫 리전의 노드 설정
export function nodesOf(architecture: Architecture): NodeSettings {
  return firstRegionOf(architecture).cluster.nodes
}

// 첫 리전의 노드 설정 몇 개만 바꾼 아키텍처
export function withNodes(architecture: Architecture, change: Partial<NodeSettings>): Architecture {
  const [first, ...others] = architecture.regions
  return { ...architecture, regions: [{ ...first, cluster: { nodes: { ...first.cluster.nodes, ...change } } }, ...others] }
}

// 기본 인스턴스(m7g.large) 하나에 꼭 count 개가 놓이는 요청량. CPU 가 먼저 찬다
export function requestsFor(count: number): PodRequests {
  return { cpu: Math.floor(INSTANCES['m7g.large'].allocatable.cpu / count), memory: 16 }
}

// 1초 = 20걸음
export const ONE_SECOND = Math.round(1 / STEP_SECONDS)

export function run(architecture: Architecture, steps: number, from: SimState = createState(architecture)): SimState {
  let state = from
  for (let i = 0; i < steps; i += 1) state = step(architecture, state)
  return state
}

export function elementOf(result: SimResult, id: string): ElementResult {
  const found = result.elements.get(id)
  if (!found) throw new Error(`결과에 ${id} 가 없다`)
  return found
}

// 그 리전(id)의 클러스터의 모습. Deployment 가 없으면 던진다
export function clusterOf({ clusters }: SimResult, regionId: string = FIRST_REGION_ID): ClusterResult {
  const cluster = clusters.get(regionId)
  if (cluster === undefined) throw new Error('클러스터가 없다')
  return cluster
}

export function flowOf(result: SimResult, connectionId: string): number {
  const found = result.connections.get(connectionId)
  if (!found) throw new Error(`결과에 연결 ${connectionId} 가 없다`)
  return found.flow
}
