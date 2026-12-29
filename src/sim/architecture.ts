// 아키텍처의 값: 요소와 연결의 묶음 (SPEC-001 "값", GLOSSARY)
// 시간은 모두 초, 비율·적중률·사용률은 0~1 이다. 계산 중의 상태(대기열, 시각)는 여기 들어가지 않는다
import type { HealthCheck, Outage } from './failover'
import type { ProductId } from './products'

// 요소의 종류. 동작은 종류가 정한다. 이름은 저장 형식과 같다. 화면(src/element)도 이 목록을 쓴다
export const KINDS = ['source', 'loadBalancer', 'compute', 'queue', 'cache', 'db', 'externalApi', 'dns'] as const

export type Kind = (typeof KINDS)[number]

// 틀 밖의 종류: 어느 리전에도 속하지 않는다(SPEC-018). 제품 표의 network 가 이것과 어긋나면 컴파일이 되지 않는다
const OUTSIDE_KINDS = ['source', 'externalApi', 'dns'] as const satisfies readonly Kind[]

export type OutsideKind = (typeof OUTSIDE_KINDS)[number]
export type RegionalKind = Exclude<Kind, OutsideKind>

// 고를 수 있는 리전(SPEC-018). 이름 · 가용 영역 · 지연은 regions.ts
export const REGION_CODES = ['ap-northeast-2', 'ap-northeast-1', 'us-east-1', 'eu-central-1'] as const

export type RegionCode = (typeof REGION_CODES)[number]

// 사용자의 위치(SPEC-018): 한국 · 일본 · 미국 동부 · 유럽 중부. 이름은 저장 형식과 같다. 곁의 리전은 regions.ts
export const USER_LOCATIONS = ['korea', 'japan', 'usEast', 'centralEurope'] as const

export type UserLocation = (typeof USER_LOCATIONS)[number]

// 부하 테스트의 모양(SPEC-005): 일정 · 서서히 · 갑자기 · 계단 · 몰아서. 이름은 저장 형식과 같다. 시각마다의 값은 shape.ts
export const SHAPES = ['flat', 'ramp', 'spike', 'step', 'burst'] as const

export type LoadShape = (typeof SHAPES)[number]

export function isLoadShape(value: string): value is LoadShape {
  return SHAPES.some((shape) => shape === value)
}

// 고를 수 있는 시험 길이(초): 5분 · 10분
export const DURATIONS = [300, 600] as const

export const DEFAULT_DURATION = DURATIONS[0]

// 트래픽 발생원
export type SourceSettings = {
  readonly requestsPerSecond: number // 꼭대기: 모양에서 가장 높은 값. 일정이면 늘 이만큼 보낸다
  readonly shape: LoadShape
  readonly location: UserLocation
}

// 로드 밸런서: 넘치면 바로 거절
export type LoadBalancerSettings = {
  readonly limit: number // 초당 한도
}

// 파드를 늘리는 방식(SPEC-008): 사용률 기준(HPA) · 큐에 쌓인 것 기준(KEDA). 이름은 저장 형식과 같다. 기본값은 methods.ts
export const POD_SCALE_METHODS = ['utilization', 'queue'] as const

export type PodScaleMethod = (typeof POD_SCALE_METHODS)[number]

// 노드를 늘리는 방식(SPEC-008)
export const NODE_SCALE_METHODS = ['karpenter', 'clusterAutoscaler'] as const

export type NodeScaleMethod = (typeof NODE_SCALE_METHODS)[number]

// 한 번에 늘리기(SPEC-008): 하나씩 · 두 배까지
export const SCALE_STEPS = ['one', 'double'] as const

export type ScaleStep = (typeof SCALE_STEPS)[number]

// 컴퓨트의 자동 확장. 방식에 없는 값(사용률 기준의 perPod·wakeInterval, 큐 기준의 targetUtilization)도 늘 들어 있다
export type AutoscaleSettings = {
  readonly enabled: boolean
  readonly method: PodScaleMethod
  readonly min: number
  readonly max: number
  readonly targetUtilization: number // 기준 사용률(사용률 기준)
  readonly perPod: number // 파드 하나가 맡을 건수(큐 기준)
  readonly interval: number // 확인 주기
  readonly wakeInterval: number // 0개에서 깨우는 주기(큐 기준)
  readonly step: ScaleStep // 한 번에 늘리기
  readonly scaleDownWait: number // 줄이기 전 기다림
  // 파드의 한살이(SPEC-022). 자동 확장이 꺼져 있어도 쓰인다. 값을 바꾸면 그 뒤에 놓이거나 없어지는 파드부터다
  readonly startupTime: number // 파드가 뜨는 시간: 놓인 뒤 컨테이너가 뜰 때까지(ContainerCreating)
  readonly readyTime: number // 준비까지: 뜬 뒤 준비 확인을 지날 때까지(Running 0/1). 0 이면 준비 확인이 없다
  readonly terminationTime: number // 끝나는 시간: 지워진 뒤 사라질 때까지(Terminating)
}

// 고를 수 있는 인스턴스 종류(SPEC-012). 이름은 저장 형식과 같고 차례는 고르는 칸의 차례다. 크기는 instances.ts
export const INSTANCE_TYPES = ['t4g.medium', 'c7g.large', 'm7g.large', 'r7g.large', 'm7g.xlarge', 'm7g.2xlarge'] as const

export type InstanceType = (typeof INSTANCE_TYPES)[number]

// 클러스터의 노드(SPEC-006·010): 모든 Deployment 의 파드가 놓이는 자리의 묶음. 범위는 validate.ts, 기본값은 products.ts 의 DEFAULT_CLUSTER
export type NodeSettings = {
  readonly method: NodeScaleMethod
  readonly instanceType: InstanceType // 노드 한 대의 크기. 노드는 모두 같은 종류다
  readonly min: number
  readonly max: number
  readonly callInterval: number // 부르기까지: 이 간격마다 자리 없는 파드를 보고 노드를 부른다
  readonly startupTime: number // 노드가 뜨는 시간
  readonly emptyWait: number // 빈 노드를 지우기까지
}

// 요청량(SPEC-012): 파드 하나가 노드에서 차지하는 자리. 쿠버네티스의 단위의 정수다
export type PodRequests = {
  readonly cpu: number // m. 1000m 가 vCPU 하나
  readonly memory: number // Mi
}

// 컴퓨트: 처리 한도 = 개수 × 동시 처리 수 ÷ 한 건에 걸리는 시간
export type ComputeSettings = {
  readonly count: number
  readonly concurrency: number // 하나당 동시 처리 수
  readonly workTime: number // 자기 일 시간
  readonly requests: PodRequests // 자리만 정하고 처리 한도에는 들지 않는다. 노드에 놓이지 않는 제품(Lambda)에서는 쓰지 않는다
  readonly autoscale: AutoscaleSettings | null // 자동 확장이 없는 제품(Lambda)은 null
  readonly rollout: RolloutSettings | null // 배포(SPEC-024). Deployment 가 아닌 제품(Lambda)은 null
}

// 롤링 배포의 값(SPEC-024). 적어 둔 배포는 시험마다 한 번이고, maxSurge · maxUnavailable 은 단추로 건 배포도 쓴다
export type RolloutSettings = {
  readonly enabled: boolean // 적어 둔 배포를 하는가
  readonly start: number // 시작 시각(초). 시험 길이까지
  // 0 ~ 100 의 정수 퍼센트. 올림과 내림이 있는 값이라 0~1 의 소수로 두지 않는다(0.07 × 100 이 7 을 살짝 넘는다)
  readonly maxSurge: number
  readonly maxUnavailable: number
}

// 클러스터(SPEC-010): 리전마다 하나(SPEC-018). 그 리전의 요소 가운데 제품이 EKS 인 컴퓨트(Deployment, products.ts 의 isDeployment)가 모두 여기에 속한다
// Deployment 가 없어도 값은 남는다
export type ClusterSettings = {
  readonly nodes: NodeSettings
}

// 리전(SPEC-018). 요소는 코드가 아니라 id 로 제 리전을 가리킨다: 코드를 바꿔도 요소는 그대로다
export type Region = {
  readonly id: string
  readonly code: RegionCode
  readonly cluster: ClusterSettings
  readonly outage?: Outage // 장애(SPEC-020). 걸지 않았으면 없다
}

// 문서에 처음부터 있는 리전의 id. 앞 판의 문서를 옮길 때도 이것이다. 새 id 는 1 부터 세므로(src/edit/ids.ts) 겹치지 않는다
export const FIRST_REGION_ID = 'r0'

// 큐: 쌓이기만 한다
export type QueueSettings = {
  readonly maxWait: number // 기다려도 되는 시간
}

// 캐시: 나가는 호출에는 놓친 것만 흐른다
export type CacheSettings = {
  readonly limit: number // 초당 한도
  readonly workTime: number
  readonly hitRate: number // 적중률
}

// DB: 처리 한도 = 동시 처리 수 ÷ 한 건에 걸리는 시간
export type DbSettings = {
  readonly concurrency: number
  readonly workTime: number
}

// 외부 API: 넘치면 바로 거절
export type ExternalApiSettings = {
  readonly limitPerMinute: number // 분당 한도
  readonly workTime: number
}

// Route 53 이 사용자를 리전에 나누는 정책(SPEC-019): 지연 기반 · 가중치 · 장애 조치. 이름은 저장 형식과 같다. 몫은 routes.ts
export const ROUTING_POLICIES = ['latency', 'weighted', 'failover'] as const

export type RoutingPolicy = (typeof ROUTING_POLICIES)[number]

// 나누는 곳. 한도도 자기 일도 없다. 정책에 딸린 값(가중치, 주)은 나가는 연결에 있다
export type DnsSettings = {
  readonly policy: RoutingPolicy
  readonly healthCheck: HealthCheck // 상태 확인(SPEC-020). 꺼져 있어도 값은 남는다
}

// 종류마다 설정값의 모양 (SPEC-001 "종류 일곱 개" 표)
export type SettingsByKind = {
  readonly source: SourceSettings
  readonly loadBalancer: LoadBalancerSettings
  readonly compute: ComputeSettings
  readonly queue: QueueSettings
  readonly cache: CacheSettings
  readonly db: DbSettings
  readonly externalApi: ExternalApiSettings
  readonly dns: DnsSettings
}

// 종류와 그 종류의 설정값 짝. kind 를 보면 settings 의 모양이 좁혀진다
export type KindSettings<K extends Kind = Kind> = {
  [P in K]: { readonly kind: P; readonly settings: SettingsByKind[P] }
}[K]

// 요소. 제품은 제품 표(products.ts)의 열쇠다. 틀 안에 드는 종류에만 리전(id)이 있다
export type SimElement = ElementBase & (KindSettings<OutsideKind> | (KindSettings<RegionalKind> & { readonly region: string }))

type ElementBase = {
  readonly id: string
  readonly product: ProductId
  readonly name: string
  readonly x: number
  readonly y: number
}

// 틀 안에 드는 것인가. 요소면 region 이 있는 쪽으로, 종류와 설정값의 짝이면 틀 안의 종류로 좁혀진다
export function isInRegion<T extends { readonly kind: Kind }>(value: T): value is Extract<T, { readonly kind: RegionalKind }> {
  return !OUTSIDE_KINDS.some((kind) => kind === value.kind)
}

// 연결. 방식(호출·넣기·꺼내기)은 적지 않고 끝의 종류에서 구한다(connectionMode)
export type Connection = {
  readonly id: string
  readonly from: string // 앞 요소 id
  readonly to: string // 뒤 요소 id
  readonly share: number // 비율
  readonly timeout: number // 호출에만 쓴다
  readonly retries: number // 호출에만 쓴다
  // Route 53 에서 나가는 연결에만 쓴다(SPEC-019). 앞의 셋은 거기서 쓰지 않는다. 정책을 바꿔도 남는다
  readonly weight: number // 가중치
  readonly primary: boolean // 장애 조치의 주. 한 Route 53 에 하나도 없으면 먼저 이은 연결이 주다
}

export type Architecture = {
  readonly duration: number // 시험 길이. DURATIONS 가운데 하나(아니면 검사가 문제로 알린다)
  readonly regions: readonly Region[] // 하나에서 셋까지(MAX_REGIONS), 만든 차례
  readonly elements: readonly SimElement[]
  readonly connections: readonly Connection[]
}

export type SourceElement = Extract<SimElement, { readonly kind: 'source' }>
export type ComputeElement = Extract<SimElement, { readonly kind: 'compute' }>

// 첫 리전. 새 요소의 리전을 정할 것이 없을 때 이것이다(SPEC-018 "놓기와 옮기기")
export function firstRegionOf({ regions }: Architecture): Region {
  return regions[0]
}

// 요소의 리전. 틀 밖의 것은 null
export function regionOf({ regions }: Architecture, element: SimElement): Region | null {
  return isInRegion(element) ? (regions.find(({ id }) => id === element.region) ?? null) : null
}

// 요소의 리전의 id. 틀 밖의 것은 null
export function regionIdOf(element: SimElement): string | null {
  return isInRegion(element) ? element.region : null
}

// 요소가 하나도 없는 리전을 뺀다. 마지막 하나는 남는다. 뺄 것이 없으면 받은 객체 그대로다
export function withoutEmptyRegions(architecture: Architecture): Architecture {
  const used = new Set(architecture.elements.filter(isInRegion).map(({ region }) => region))
  const kept = architecture.regions.filter(({ id }) => used.has(id))
  if (kept.length === architecture.regions.length) return architecture
  const regions = kept.length > 0 ? kept : architecture.regions.slice(0, 1)
  return regions.length === architecture.regions.length ? architecture : { ...architecture, regions }
}

// 나가는 연결이 없는 Route 53(SPEC-019). 이리로 가는 요청은 갈 곳이 없다
export function emptyDnsOf({ elements, connections }: Architecture): SimElement[] {
  const linked = new Set(connections.map(({ from }) => from))
  return elements.filter(({ id, kind }) => kind === 'dns' && !linked.has(id))
}

// 이어진(나가는 연결이 있는) 발생원. 보낼 곳이 없는 발생원은 트래픽으로 세지 않는다
export function connectedSourcesOf(architecture: Architecture): SourceElement[] {
  const { elements, connections } = architecture
  const deadEnds = new Set(emptyDnsOf(architecture).map(({ id }) => id))
  const connected = new Set(connections.filter(({ to }) => !deadEnds.has(to)).map(({ from }) => from))
  return elements.filter((element): element is SourceElement => element.kind === 'source' && connected.has(element.id))
}

// 연결의 방식: 호출 · 넣기 · 꺼내기
export type ConnectionMode = 'call' | 'enqueue' | 'dequeue'

// 뒤가 큐면 넣기, 앞이 큐면 꺼내기, 그 밖은 호출 (SPEC-001 정한 것 나)
export function connectionMode(fromKind: Kind, toKind: Kind): ConnectionMode {
  if (toKind === 'queue') return 'enqueue'
  if (fromKind === 'queue') return 'dequeue'
  return 'call'
}

// 기본값(비율 1, 타임아웃 3초, 재시도 0, 가중치 100)으로 연결을 만든다
export function createConnection(id: string, from: string, to: string): Connection {
  return { id, from, to, share: 1, timeout: 3, retries: 0, weight: 100, primary: false }
}
