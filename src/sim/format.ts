// 저장 형식: 판 번호가 붙은 JSON 하나 (SPEC-001 "값", ADR 001)
// 읽을 때는 타입 단언 없이 모양을 하나씩 확인하고, 실패는 던지지 않고 값으로 돌려준다
import {
  DEFAULT_DURATION,
  FIRST_REGION_ID,
  INSTANCE_TYPES,
  isInRegion,
  isLoadShape,
  KINDS,
  NODE_SCALE_METHODS,
  POD_SCALE_METHODS,
  REGION_CODES,
  ROUTING_POLICIES,
  SCALE_STEPS,
  USER_LOCATIONS,
  type Architecture,
  type AutoscaleSettings,
  type InstanceType,
  type Connection,
  type Kind,
  type KindSettings,
  type LoadShape,
  type NodeSettings,
  type PodRequests,
  type Region,
  type RolloutSettings,
  type SettingsByKind,
  type SimElement,
} from './architecture'
import { CHECK_INTERVALS, DEFAULT_HEALTH_CHECK, type HealthCheck, type Outage } from './failover'
import { INSTANCES } from './instances'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from './methods'
import { DEFAULT_CLUSTER, DEFAULT_REQUESTS, isProductId, PRODUCTS } from './products'
import { DEFAULT_ROLLOUT } from './rollout'
import { rangeOf, unknownShape, type Problem } from './validate'

// 판 2(SPEC-005): 맨 위 duration(시험 길이), 발생원 설정값의 shape(모양)
// 판 3(SPEC-006): 컴퓨트 설정값의 nodes(노드 설정, Lambda 는 null)
// 판 4(SPEC-008): 자동 확장과 노드의 방식(method)과 방식마다의 값
// 판 5(SPEC-010): 맨 위 cluster(클러스터 하나의 노드 설정). 컴퓨트의 nodes 는 없어짐
// 판 6(SPEC-012): 컴퓨트 설정값의 requests(요청량), 클러스터 노드 설정의 instanceType(인스턴스 종류). 노드 설정의 podsPerNode 는 없어짐
// 판 7(SPEC-018): 맨 위 regions(리전마다 코드와 cluster), 틀 안에 드는 요소의 region, 발생원 설정값의 location(위치). 맨 위 cluster 는 없어짐
// 판 8(SPEC-019): 종류 dns(Route 53)와 그 설정값 policy(정책), 모든 연결의 weight(가중치) · primary(주)
// 판 9(SPEC-020): Route 53 설정값의 healthCheck(상태 확인), 리전의 outage(장애, 걸지 않았으면 없다)
// 판 10(SPEC-022): 자동 확장 설정값의 readyTime(준비까지) · terminationTime(끝나는 시간)
// 판 11(SPEC-024): 컴퓨트 설정값의 rollout(배포, Lambda 는 null)
// 앞 판은 읽을 때 1 → 2 → … → 11 을 차례로 옮긴다(MIGRATIONS)
export const FORMAT_VERSION = 11

// 읽지 못한 이유의 종류. 사람이 읽는 문장은 화면이 붙인다(검사의 문제 코드와 같은 방식, SPEC-004 "파일 불러오기")
export type ParseFailureCode =
  | 'notJson' // JSON 이 아니다
  | 'wrongShape' // JSON 이지만 저장 형식의 모양이 아니다(판 번호가 없거나 수가 아님, 필드가 빠졌거나 모르는 종류·제품)
  | 'newerVersion' // 판 번호가 이 앱의 것보다 크다(더 새 판에서 만든 파일)
  | 'otherVersion' // 판 번호가 수이지만 이 앱의 것보다 작고, 옮길 수 있는 판(1~9)도 아니다

// name: 저장 형식의 아키텍처 이름(SPEC-004). 없거나 빈칸뿐이면 null — 부르는 쪽이 파일 이름 같은 것을 쓴다
// 계산은 이름을 모르므로 Architecture 밖에 둔다
// errors: 개발자가 읽는 자세한 문장(경로 포함). 화면에 그대로 내지 않는다
export type ParseResult =
  | { readonly ok: true; readonly name: string | null; readonly architecture: Architecture }
  | { readonly ok: false; readonly code: ParseFailureCode; readonly errors: readonly string[] }
  // 모양은 저장 형식이지만 값에 문제가 있다: 넷 밖의 모양(shape). 타입에 담을 수 없는 값이라 검사 대신 여기서 같은 문제로 알린다
  | { readonly ok: false; readonly code: 'invalid'; readonly problems: readonly Problem[]; readonly errors: readonly string[] }

// 같은 아키텍처는 늘 같은 글자가 된다: 맨 위는 판 번호·이름·시험 길이·리전·요소·연결 순서, 그 안의 필드는 이름 순서(SPEC-004 #92).
// 값을 만든 길(예시·명령·읽기)마다 필드 순서가 달라도 글자가 같아, 글자로 같은 문서인지 견줄 수 있다(isOpenUntouched).
// 읽기는 순서를 보지 않으므로 예전 순서로 쓴 저장 값·파일도 그대로 읽힌다
export function serializeArchitecture(architecture: Architecture, name: string): string {
  const saved = {
    version: FORMAT_VERSION,
    name,
    duration: architecture.duration,
    regions: architecture.regions.map(sortedFields),
    elements: architecture.elements.map(sortedFields),
    connections: architecture.connections.map(sortedFields),
  }
  return JSON.stringify(saved, null, 2)
}

// 객체의 필드를 이름 순서로 다시 놓는다(안쪽 객체까지). 목록·수·글자는 그대로
function sortedFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedFields)
  if (!isRecord(value)) return value
  const keys = Object.keys(value).sort()
  return Object.fromEntries(keys.map((key) => [key, sortedFields(value[key])]))
}

export function parseArchitecture(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return failure('notJson', ['JSON 이 아니다'])
  }
  if (!isRecord(data)) return failure('wrongShape', ['맨 위가 객체가 아니다'])
  // 판이 다르면 필드 모양도 다를 수 있으니 더 읽지 않는다
  const version = data.version
  const message = `판 번호가 1~${FORMAT_VERSION} 의 정수가 아니다: ${String(version)}`
  if (!isFiniteNumber(version)) return failure('wrongShape', [message])
  if (version > FORMAT_VERSION) return failure('newerVersion', [message])
  if (version < 1 || !Number.isInteger(version)) return failure('otherVersion', [message])

  const saved = MIGRATIONS.slice(version - 1).reduce((older, migrate) => migrate(older), data)

  const errors: string[] = []
  const problems: Problem[] = []
  const name = readName(saved.name, errors)
  const { duration } = saved
  if (!isFiniteNumber(duration)) errors.push('duration: 수가 아니다')
  const regions = listOf(saved.regions, 'regions', errors).map((item, index) => readRegion(fieldsOf(item, `regions[${index}]`, errors)))
  const elements = listOf(saved.elements, 'elements', errors).flatMap(
    (item, index) => readElement(fieldsOf(item, `elements[${index}]`, errors), errors, problems) ?? [],
  )
  const connections = listOf(saved.connections, 'connections', errors).map((item, index) =>
    readConnection(fieldsOf(item, `connections[${index}]`, errors)),
  )
  if (errors.length > 0 || !isFiniteNumber(duration)) return failure('wrongShape', errors)
  if (problems.length > 0) return { ok: false, code: 'invalid', problems, errors }
  return { ok: true, name, architecture: { duration, regions, elements, connections } }
}

// 판 n 을 다음 판으로 옮기는 함수가 n - 1 번째에 있다
const MIGRATIONS: ReadonlyArray<(data: Record<string, unknown>) => Record<string, unknown>> = [
  fromVersion1,
  fromVersion2,
  fromVersion3,
  fromVersion4,
  fromVersion5,
  fromVersion6,
  fromVersion7,
  fromVersion8,
  fromVersion9,
  fromVersion10,
]

// 판 1(v0.1) → 판 2: 발생원의 모양은 일정, 시험 길이는 5분. 판 1 에는 두 필드가 없었으므로 들어 있어도 보지 않는다
// 모양이 다른 값은 그대로 두어 읽는 쪽이 어디가 다른지 알린다
function fromVersion1(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withFlatShape) : data.elements
  return { ...data, duration: DEFAULT_DURATION, elements }
}

function withFlatShape(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'source' || !isRecord(element.settings)) return element
  return { ...element, settings: { ...element.settings, shape: 'flat' } }
}

// 판 5 까지의 노드당 파드 수의 기본값과 범위. 앞 판의 것이라 지금의 표(products.ts·validate.ts)에는 없다
const OLD_PODS_PER_NODE = { value: 4, min: 1, max: 32 } as const
const OLD_NODES = { ...DEFAULT_CLUSTER.nodes, podsPerNode: OLD_PODS_PER_NODE.value }

// 판 2(SPEC-005) → 판 3: 컴퓨트에 그 제품의 노드 기본값(Lambda 는 null). 판 2 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion2(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withDefaultNodes) : data.elements
  return { ...data, elements }
}

function withDefaultNodes(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'compute' || !isRecord(element.settings)) return element
  if (typeof element.product !== 'string' || !isProductId(element.product)) return element
  const nodes = element.product === 'eks' ? roomFor(podsOf(element.settings)) : null
  return { ...element, settings: { ...element.settings, nodes } }
}

// 앞 판의 파드: 개수와 파드 최대 가운데 큰 쪽. 자동 확장이 꺼져 있어도 파드 최대를 본다(켜면 바로 쓰이는 값이다)
function podsOf(settings: Record<string, unknown>): number {
  const max = isRecord(settings.autoscale) ? settings.autoscale.max : 0
  return Math.max(...[settings.count, max].filter(isFiniteNumber), 0)
}

// 파드가 다 들어가지 않으면 노드 최대를 들어갈 만큼으로 올린다(범위의 끝까지).
// 앞 판에서 만든 것이 열자마자 "자리 없음"으로 무너지지 않게 하려는 것이다
function roomFor(pods: number): typeof OLD_NODES {
  const needed = Math.ceil(pods / OLD_NODES.podsPerNode)
  return { ...OLD_NODES, max: Math.min(Math.max(OLD_NODES.max, needed), rangeOf('nodes.max').max) }
}

// 판 3(SPEC-006) → 판 4: 파드는 사용률 기준, 노드는 Karpenter 와 그 방식의 기본값. 그때 넣은 값은 그대로 둔다
// 판 3 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion3(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withDefaultMethods) : data.elements
  return { ...data, elements }
}

function withDefaultMethods(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'compute' || !isRecord(element.settings)) return element
  const { autoscale, nodes } = element.settings
  const settings = {
    ...element.settings,
    autoscale: isRecord(autoscale) ? withUtilizationMethod(autoscale) : autoscale,
    nodes: isRecord(nodes) ? withKarpenter(nodes) : nodes,
  }
  return { ...element, settings }
}

function withUtilizationMethod(autoscale: Record<string, unknown>): Record<string, unknown> {
  const { step, scaleDownWait } = POD_METHOD_DEFAULTS.utilization.values
  const { perPod, wakeInterval } = POD_METHOD_DEFAULTS.queue.values
  return { ...withOnePod(autoscale), method: 'utilization', perPod, wakeInterval, step, scaleDownWait }
}

// 앞 판은 파드 최소 0 을 받았지만 사용률 기준은 1 부터다. 저장된 것이 열리지 않게 되지 않도록 1 로 올린다(최대도 0 이면 함께)
function withOnePod(autoscale: Record<string, unknown>): Record<string, unknown> {
  if (autoscale.min !== 0) return autoscale
  return { ...autoscale, min: 1, max: autoscale.max === 0 ? 1 : autoscale.max }
}

function withKarpenter(nodes: Record<string, unknown>): Record<string, unknown> {
  const { callInterval, emptyWait } = NODE_METHOD_DEFAULTS.karpenter.values
  return { ...nodes, method: 'karpenter', callInterval, emptyWait }
}

// 판 4(SPEC-008) → 판 5: EKS 컴퓨트마다 있던 노드 설정을 클러스터 하나로 합친다
// 노드 최대는 더하고(범위의 끝까지) 나머지는 요소 목록에서 첫 EKS 컴퓨트의 값, EKS 컴퓨트가 없으면 기본값이다
// 모양이 다른 값은 그대로 넘겨 읽는 쪽이 cluster.nodes 의 어디가 다른지 알린다. 컴퓨트에 남은 nodes 는 읽는 쪽이 보지 않는다
function fromVersion4(data: Record<string, unknown>): Record<string, unknown> {
  const elements: readonly unknown[] = Array.isArray(data.elements) ? data.elements : []
  const settings = elements.flatMap((element) => (isRecord(element) && element.product === 'eks' && isRecord(element.settings) ? [element.settings] : []))
  return { ...data, cluster: { nodes: settings.length === 0 ? OLD_NODES : mergedNodes(settings.map(({ nodes }) => nodes)) } }
}

function mergedNodes(all: readonly unknown[]): unknown {
  const records = all.filter(isRecord)
  const maxes = records.map(({ max }) => max).filter(isFiniteNumber)
  if (maxes.length < all.length) return all.find((nodes) => !isRecord(nodes) || !isFiniteNumber(nodes.max))
  const total = maxes.reduce((sum, max) => sum + max, 0)
  return { ...records[0], max: Math.min(total, rangeOf('nodes.max').max) }
}

// 판 5(SPEC-010) → 판 6: "노드당 파드 수"를 노드 하나에 그만큼 놓이는 인스턴스 종류와 요청량으로 바꾼다. 요청량은 모든 컴퓨트에 같은 값이다
// 노드당 파드 수가 빠졌거나 그때의 범위 밖이면 채우지 않고 비워 두어, 읽는 쪽이 모양이 다르다고 알린다
// 판 5 에는 없던 필드라 instanceType·requests 가 들어 있어도 보지 않는다
function fromVersion5(data: Record<string, unknown>): Record<string, unknown> {
  const nodes = isRecord(data.cluster) ? data.cluster.nodes : undefined
  if (!isRecord(nodes)) return data
  const size = sizeForPodsPerNode(nodes.podsPerNode)
  const withRequests = (element: unknown): unknown => {
    if (!isRecord(element) || element.kind !== 'compute' || !isRecord(element.settings)) return element
    return { ...element, settings: { ...element.settings, requests: size?.requests } }
  }
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withRequests) : data.elements
  return { ...data, cluster: { nodes: { ...nodes, instanceType: size?.instanceType } }, elements }
}

const OLD_MEMORY = 256 // Mi. 32개가 놓여도 메모리가 먼저 차지 않는 값

// 노드 하나에 파드가 꼭 그만큼 놓이는 크기. 앞 판의 기본값이면 지금의 기본값이다
// 그 밖에는 CPU 를 그 수로 나눈 값(내림)이다. 30 부터는 m7g.large 의 파드 수 상한(29)을 넘어 한 단계 큰 것으로 한다
function sizeForPodsPerNode(podsPerNode: unknown): { readonly instanceType: InstanceType; readonly requests: PodRequests } | null {
  if (!isFiniteNumber(podsPerNode) || !Number.isInteger(podsPerNode)) return null
  if (podsPerNode < OLD_PODS_PER_NODE.min || podsPerNode > OLD_PODS_PER_NODE.max) return null
  if (podsPerNode === OLD_PODS_PER_NODE.value) return { instanceType: 'm7g.large', requests: DEFAULT_REQUESTS }
  const instanceType = podsPerNode <= INSTANCES['m7g.large'].maxPods ? 'm7g.large' : 'm7g.xlarge'
  return { instanceType, requests: { cpu: Math.floor(INSTANCES[instanceType].allocatable.cpu / podsPerNode), memory: OLD_MEMORY } }
}

// 판 6(SPEC-012) → 판 7: 하나이던 클러스터가 서울 리전의 것이 되고, 틀 안에 드는 요소는 모두 그 리전에 들고, 사용자는 한국에 있다
// 판 6 에는 없던 필드라 regions·region·location 이 들어 있어도 보지 않는다
function fromVersion6(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withFirstRegion) : data.elements
  return { ...data, regions: [{ id: FIRST_REGION_ID, code: 'ap-northeast-2', cluster: data.cluster }], elements }
}

function withFirstRegion(element: unknown): unknown {
  if (!isRecord(element) || typeof element.kind !== 'string' || !isKind(element.kind)) return element
  if (isInRegion({ kind: element.kind })) return { ...element, region: FIRST_REGION_ID }
  return element.kind === 'source' && isRecord(element.settings) ? { ...element, settings: { ...element.settings, location: 'korea' } } : element
}

// 연결을 만들 때의 기본값(createConnection)
const DEFAULT_ROUTING = { weight: 100, primary: false } as const

// 판 7(SPEC-018) → 판 8: 연결마다 가중치와 주의 기본값. 판 7 에는 Route 53 이 없어 결과에 쓰이지 않는다. 판 7 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion7(data: Record<string, unknown>): Record<string, unknown> {
  const connections: unknown = Array.isArray(data.connections)
    ? data.connections.map((connection: unknown) => (isRecord(connection) ? { ...connection, ...DEFAULT_ROUTING } : connection))
    : data.connections
  return { ...data, connections }
}

// 판 8(SPEC-019) → 판 9: Route 53 마다 상태 확인의 기본값, 장애를 건 리전은 없다. 장애가 없으면 상태 확인은 결과에 쓰이지 않는다. 판 8 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion8(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withDefaultHealthCheck) : data.elements
  const regions: unknown = Array.isArray(data.regions) ? data.regions.map((region: unknown) => (isRecord(region) ? { ...region, outage: undefined } : region)) : data.regions
  return { ...data, regions, elements }
}

function withDefaultHealthCheck(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'dns' || !isRecord(element.settings)) return element
  return { ...element, settings: { ...element.settings, healthCheck: DEFAULT_HEALTH_CHECK } }
}

// 판 9(SPEC-020) → 판 10: 준비까지 0초 · 끝나는 시간 0초. 뜨면 바로 받고 없애면 그 걸음에 사라지던 때와 결과가 같다. 뜨는 시간은 그대로다. 판 9 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion9(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withoutPodWaits) : data.elements
  return { ...data, elements }
}

function withoutPodWaits(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'compute' || !isRecord(element.settings) || !isRecord(element.settings.autoscale)) return element
  return { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, readyTime: 0, terminationTime: 0 } } }
}

// 판 10(SPEC-022) → 판 11: 배포는 꺼진 채이고 두 값은 25%. 걸지 않은 배포는 결과에 쓰이지 않는다. 판 10 에는 없던 필드라 들어 있어도 보지 않는다
function fromVersion10(data: Record<string, unknown>): Record<string, unknown> {
  const elements: unknown = Array.isArray(data.elements) ? data.elements.map(withDefaultRollout) : data.elements
  return { ...data, elements }
}

function withDefaultRollout(element: unknown): unknown {
  if (!isRecord(element) || element.kind !== 'compute' || !isRecord(element.settings)) return element
  return { ...element, settings: { ...element.settings, rollout: element.product === 'eks' ? DEFAULT_ROLLOUT : null } }
}

function failure(code: ParseFailureCode, errors: readonly string[]): ParseResult {
  return { ok: false, code, errors }
}

// 판 1 에 이름이 없던 파일도 읽는다(없으면 null). 있는데 글자가 아니면 모양이 다른 파일이다
function readName(value: unknown, errors: string[]): string | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') {
    errors.push('name: 글자가 아니다')
    return null
  }
  return value.trim() === '' ? null : value
}

function readElement(fields: Fields, errors: string[], problems: Problem[]): SimElement | null {
  const kind = fields.raw('kind')
  if (typeof kind !== 'string' || !isKind(kind)) {
    errors.push(`${fields.path}.kind: 모르는 종류다: ${String(kind)}`)
    return null
  }
  const product = fields.raw('product')
  if (typeof product !== 'string' || !isProductId(product)) {
    errors.push(`${fields.path}.product: 모르는 제품이다: ${String(product)}`)
    return null
  }
  if (PRODUCTS[product].kind !== kind) {
    errors.push(`${fields.path}.product: ${product} 는 ${kind} 의 제품이 아니다`)
    return null
  }
  const id = fields.string('id')
  const settings = fields.object('settings')
  if (kind === 'source' && !isLoadShape(settings.string('shape'))) problems.push(unknownShape(id))
  const base = { id, product, name: fields.string('name'), x: fields.number('x'), y: fields.number('y') }
  const values: KindSettings = readKindSettings(kind, settings)
  return isInRegion(values) ? { ...base, ...values, region: fields.string('region') } : { ...base, ...values }
}

// 코드의 겹침과 리전의 수는 검사(validate.ts)가 본다
function readRegion(fields: Fields): Region {
  return {
    id: fields.string('id'),
    code: fields.oneOf('code', REGION_CODES),
    cluster: { nodes: readNodes(fields.object('cluster').object('nodes')) },
    ...(fields.raw('outage') === undefined ? {} : { outage: readOutage(fields.object('outage')) }),
  }
}

// 길이가 null 이면 "끝까지"다
function readOutage(f: Fields): Outage {
  return { start: f.number('start'), length: f.raw('length') === null ? null : f.number('length') }
}

function readConnection(fields: Fields): Connection {
  return {
    id: fields.string('id'),
    from: fields.string('from'),
    to: fields.string('to'),
    share: fields.number('share'),
    timeout: fields.number('timeout'),
    retries: fields.number('retries'),
    weight: fields.number('weight'),
    primary: fields.boolean('primary'),
  }
}

// 종류마다 설정값을 읽는 법 (SPEC-001 "종류 일곱 개" 표)
const SETTINGS_READERS: { readonly [K in Kind]: (fields: Fields) => SettingsByKind[K] } = {
  source: (f) => ({ requestsPerSecond: f.number('requestsPerSecond'), shape: readShape(f.raw('shape')), location: f.oneOf('location', USER_LOCATIONS) }),
  loadBalancer: (f) => ({ limit: f.number('limit') }),
  compute: (f) => ({
    count: f.number('count'),
    concurrency: f.number('concurrency'),
    workTime: f.number('workTime'),
    requests: readRequests(f.object('requests')),
    autoscale: f.raw('autoscale') === null ? null : readAutoscale(f.object('autoscale')),
    rollout: f.raw('rollout') === null ? null : readRollout(f.object('rollout')),
  }),
  queue: (f) => ({ maxWait: f.number('maxWait') }),
  cache: (f) => ({ limit: f.number('limit'), workTime: f.number('workTime'), hitRate: f.number('hitRate') }),
  db: (f) => ({ concurrency: f.number('concurrency'), workTime: f.number('workTime') }),
  externalApi: (f) => ({ limitPerMinute: f.number('limitPerMinute'), workTime: f.number('workTime') }),
  dns: (f) => ({ policy: f.oneOf('policy', ROUTING_POLICIES), healthCheck: readHealthCheck(f.object('healthCheck')) }),
}

// 넷 밖의 모양은 readElement 가 문제로 알린다. 여기의 flat 은 밖으로 나가지 않는 자리값이다
function readShape(value: unknown): LoadShape {
  return typeof value === 'string' && isLoadShape(value) ? value : 'flat'
}

function readHealthCheck(f: Fields): HealthCheck {
  return { enabled: f.boolean('enabled'), interval: f.oneOf('interval', CHECK_INTERVALS), threshold: f.number('threshold') }
}

function readRequests(f: Fields): PodRequests {
  return { cpu: f.number('cpu'), memory: f.number('memory') }
}

function readAutoscale(f: Fields): AutoscaleSettings {
  return {
    enabled: f.boolean('enabled'),
    method: f.oneOf('method', POD_SCALE_METHODS),
    min: f.number('min'),
    max: f.number('max'),
    targetUtilization: f.number('targetUtilization'),
    perPod: f.number('perPod'),
    interval: f.number('interval'),
    wakeInterval: f.number('wakeInterval'),
    step: f.oneOf('step', SCALE_STEPS),
    scaleDownWait: f.number('scaleDownWait'),
    startupTime: f.number('startupTime'),
    readyTime: f.number('readyTime'),
    terminationTime: f.number('terminationTime'),
  }
}

function readRollout(f: Fields): RolloutSettings {
  return { enabled: f.boolean('enabled'), start: f.number('start'), maxSurge: f.number('maxSurge'), maxUnavailable: f.number('maxUnavailable') }
}

function readNodes(f: Fields): NodeSettings {
  return {
    method: f.oneOf('method', NODE_SCALE_METHODS),
    instanceType: f.oneOf('instanceType', INSTANCE_TYPES),
    min: f.number('min'),
    max: f.number('max'),
    callInterval: f.number('callInterval'),
    emptyWait: f.number('emptyWait'),
    startupTime: f.number('startupTime'),
  }
}

// 같은 kind 로 읽는 법을 고르므로 종류와 설정값이 어긋나지 않는다
function readKindSettings<K extends Kind>(kind: K, settings: Fields): KindSettings<K> {
  return { kind, settings: SETTINGS_READERS[kind](settings) }
}

// 객체 하나의 필드를 읽는다. 모양이 다르면 errors 에 경로와 함께 적고 자리값을 돌려준다
// 자리값은 밖으로 나가지 않는다: errors 나 problems 가 하나라도 있으면 parseArchitecture 가 실패를 돌려준다
type Fields = {
  readonly path: string
  raw(key: string): unknown
  number(key: string): number
  string(key: string): string
  boolean(key: string): boolean
  oneOf<T extends string | number>(key: string, options: readonly [T, ...T[]]): T
  object(key: string): Fields
}

function fieldsOf(value: unknown, path: string, errors: string[]): Fields {
  const record: Record<string, unknown> = isRecord(value) ? value : {}
  if (!isRecord(value)) errors.push(`${path}: 객체가 아니다`)

  function read<T>(key: string, check: (field: unknown) => field is T, expected: string, placeholder: T): T {
    const field = record[key]
    if (check(field)) return field
    errors.push(`${path}.${key}: ${expected}`)
    return placeholder
  }

  return {
    path,
    raw: (key) => record[key],
    number: (key) => read(key, isFiniteNumber, '수가 아니다', 0),
    string: (key) => read(key, (field) => typeof field === 'string', '글자가 아니다', ''),
    boolean: (key) => read(key, (field) => typeof field === 'boolean', '참·거짓이 아니다', false),
    oneOf: (key, options) =>
      read(key, (field): field is (typeof options)[number] => options.some((option) => option === field), `${options.join('·')} 가운데 하나가 아니다`, options[0]),
    object: (key) => fieldsOf(record[key], `${path}.${key}`, errors),
  }
}

function listOf(value: unknown, path: string, errors: string[]): readonly unknown[] {
  if (Array.isArray(value)) return value
  errors.push(`${path}: 목록이 아니다`)
  return []
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isKind(value: string): value is Kind {
  return KINDS.some((kind) => kind === value)
}
