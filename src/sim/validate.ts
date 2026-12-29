// 검사 (SPEC-001 "이을 수 있는 짝", "예외와 경계 상황"). 계산은 검사를 통과한 아키텍처만 받는다
// 문제의 종류는 코드로만 나눈다. 사람이 읽는 글자는 화면이 코드와 값 이름을 보고 붙인다
import {
  DURATIONS,
  emptyDnsOf,
  isInRegion,
  isLoadShape,
  type Architecture,
  type AutoscaleSettings,
  type ClusterSettings,
  type Connection,
  type Kind,
  type NodeSettings,
  type Region,
  type RolloutSettings,
  type SimElement,
} from './architecture'
import type { Outage } from './failover'
import { MAX_REGIONS } from './regions'

export type ProblemCode =
  | 'duplicateId' // 같은 id 가 앞에 이미 있다 (요소끼리, 연결끼리 따로 본다)
  | 'unknownElement' // 연결의 앞·뒤가 없는 요소를 가리킨다
  | 'selfConnection' // 자기 자신으로 간다
  | 'pairNotAllowed' // "이을 수 있는 짝" 표에 없다
  | 'duplicateConnection' // 같은 앞·뒤 짝의 두 번째 연결이다
  | 'regionTaken' // 그 Route 53 에서 같은 리전으로 가는 두 번째 연결이다(SPEC-019)
  | 'cycle' // 순환을 이루는 연결이다
  | 'outOfRange' // 설정값이 범위를 벗어났다
  | 'minAboveMax' // 자동 확장의 최소가 최대보다 크다
  | 'podMinZero' // 사용률 기준인데 파드 최소가 0 이다(0개까지는 큐 기준만, SPEC-008)
  | 'rolloutStuck' // maxSurge 와 maxUnavailable 이 둘 다 0 이다(SPEC-024). 늘릴 수도 줄일 수도 없어 실제 API 도 받지 않는다
  | 'nodeMinAboveMax' // 노드 최소가 노드 최대보다 크다
  | 'unknownShape' // 발생원의 모양이 다섯(SHAPES) 가운데 하나가 아니다
  | 'unknownDuration' // 시험 길이가 고를 수 있는 것(DURATIONS)이 아니다
  | 'regionCount' // 리전이 하나도 없거나 셋(MAX_REGIONS)보다 많다(SPEC-018)
  | 'duplicateRegion' // 같은 코드나 같은 id 의 리전이 둘이다
  | 'unknownRegion' // 요소가 없는 리전을 가리킨다

export type Problem = {
  readonly code: ProblemCode
  readonly target: 'element' | 'connection' | 'architecture'
  readonly id: string | null // 요소·연결의 id. 아키텍처 전체의 값(시험 길이, 리전, 클러스터의 노드)이면 null
  // 값 이름. 아키텍처는 duration · regions 와 클러스터의 노드(nodes.min 처럼) · 리전의 장애(outage.start), 연결은 from·to·share·timeout·retries·weight, 요소는 설정값 이름(자동 확장·요청량·배포 안은 autoscale.min·requests.cpu·rollout.start 처럼)
  readonly field: string | null
}

// 이을 수 있는 짝: 앞 종류 → 뒤 종류
const ALLOWED_TARGETS: { readonly [K in Kind]: readonly Kind[] } = {
  source: ['loadBalancer', 'compute', 'dns'],
  loadBalancer: ['loadBalancer', 'compute'],
  compute: ['loadBalancer', 'compute', 'cache', 'db', 'externalApi', 'queue'],
  cache: ['db'],
  queue: ['compute'],
  db: [],
  externalApi: [],
  dns: ['loadBalancer', 'compute'], // 사용자가 이을 수 있는 틀 안의 종류와 같다(SPEC-019)
}

// 값의 범위 (SPEC-001 "설정값의 범위"). 고치는 화면(src/edit)도 이 표로 값 하나를 검사한다
export type Range = { readonly min: number; readonly max: number; readonly integer: boolean }

const RATIO: Range = { min: 0, max: 1, integer: false }
const NON_NEGATIVE: Range = { min: 0, max: Number.POSITIVE_INFINITY, integer: false }
const COUNT: Range = { min: 0, max: Number.POSITIVE_INFINITY, integer: true } // 개수를 세는 값
const REQUEST_CPU: Range = { min: 10, max: 8000, integer: true } // m
const REQUEST_MEMORY: Range = { min: 16, max: 32_768, integer: true } // Mi
const NODE_COUNT: Range = { min: 1, max: 100, integer: true }
const PER_POD: Range = { min: 1, max: 10_000, integer: true }
const CALL_SECONDS: Range = { min: 1, max: 600, integer: false } // 깨우는 주기·노드를 부르기까지
const WAIT_SECONDS: Range = { min: 0, max: 3600, integer: false } // 줄이기 전 기다림·빈 노드를 지우기까지
const TIMEOUT: Range = { min: 0.1, max: 60, integer: false }
const RETRIES: Range = { min: 0, max: 5, integer: true }
const WEIGHT: Range = { min: 0, max: 255, integer: true } // Route 53 의 가중치 레코드와 같다
const HEALTH_THRESHOLD: Range = { min: 1, max: 10, integer: true } // Route 53 의 실패 임계값과 같다
const START: Range = { min: 0, max: Math.max(...DURATIONS), integer: true } // 장애와 배포의 시작. 끝은 그 문서의 시험 길이다(outageProblems · elementProblems)
const ROLLOUT_PERCENT: Range = { min: 0, max: 100, integer: true }
const OUTAGE_LENGTH: Range = { min: 10, max: Number.POSITIVE_INFINITY, integer: true }

// 값 이름마다 범위. 비율·적중률·기준 사용률은 0~1, 개수를 세는 값은 0 이상의 정수, 노드의 수(SPEC-006)와 확장 방식의 값(SPEC-008)과 요청량(SPEC-012)은 따로, 그 밖의 수는 0 이상. 이름은 Problem.field 와 같다
const RANGE_OF_FIELD = {
  requestsPerSecond: NON_NEGATIVE,
  limit: NON_NEGATIVE,
  count: COUNT,
  concurrency: COUNT,
  workTime: NON_NEGATIVE,
  'requests.cpu': REQUEST_CPU,
  'requests.memory': REQUEST_MEMORY,
  maxWait: NON_NEGATIVE,
  hitRate: RATIO,
  limitPerMinute: NON_NEGATIVE,
  'autoscale.min': COUNT,
  'autoscale.max': COUNT,
  'autoscale.targetUtilization': RATIO,
  'autoscale.perPod': PER_POD,
  'autoscale.interval': NON_NEGATIVE,
  'autoscale.wakeInterval': CALL_SECONDS,
  'autoscale.scaleDownWait': WAIT_SECONDS,
  'autoscale.startupTime': NON_NEGATIVE,
  'autoscale.readyTime': NON_NEGATIVE,
  'autoscale.terminationTime': NON_NEGATIVE,
  'rollout.start': START,
  'rollout.maxSurge': ROLLOUT_PERCENT,
  'rollout.maxUnavailable': ROLLOUT_PERCENT,
  'nodes.min': NODE_COUNT,
  'nodes.max': NODE_COUNT,
  'nodes.callInterval': CALL_SECONDS,
  'nodes.startupTime': NON_NEGATIVE,
  'nodes.emptyWait': WAIT_SECONDS,
  share: RATIO,
  timeout: TIMEOUT,
  retries: RETRIES,
  weight: WEIGHT,
  'healthCheck.threshold': HEALTH_THRESHOLD,
  'outage.start': START,
  'outage.length': OUTAGE_LENGTH,
} as const satisfies Record<string, Range>

export type ValueField = keyof typeof RANGE_OF_FIELD

export function rangeOf(field: ValueField): Range {
  return RANGE_OF_FIELD[field]
}

type CheckedValue = readonly [field: ValueField, value: number]

export function validateArchitecture(architecture: Architecture): readonly Problem[] {
  const { elements, connections } = architecture
  const elementOf = new Map<string, SimElement>()
  for (const element of elements) {
    if (!elementOf.has(element.id)) elementOf.set(element.id, element)
  }
  // 앞·뒤가 모두 있는 연결만 짝과 순환을 본다
  const linked = connections.filter((connection) => elementOf.has(connection.from) && elementOf.has(connection.to))

  return [
    ...durationProblems(architecture.duration),
    ...regionProblems(architecture),
    ...architecture.regions.flatMap(({ cluster, outage }) => [...clusterProblems(cluster), ...(outage === undefined ? [] : outageProblems(outage, architecture.duration))]),
    ...duplicateIds('element', elements),
    ...elements.flatMap((element) => elementProblems(element, architecture.duration)),
    ...duplicateIds('connection', connections),
    ...connections.flatMap((connection) => connectionProblems(connection, elementOf, connections)),
    ...cycleConnections(linked).map((connection) => problemOf('cycle', 'connection', connection.id)),
  ]
}

// 막지 않는 문제. 놓고 잇는 동안 으레 지나가는 모양이라 계산 · 저장 · 열기는 그대로 되고, 화면이 그 요소에 알린다(SPEC-019 AC-3)
export type Warning = {
  readonly code: 'emptyDns' // 나가는 연결이 없는 Route 53
  readonly elementId: string
}

export function warningsOf(architecture: Architecture): readonly Warning[] {
  return emptyDnsOf(architecture).map(({ id }) => ({ code: 'emptyDns', elementId: id }))
}

function problemOf(code: ProblemCode, target: Problem['target'], id: string | null, field: string | null = null): Problem {
  return { code, target, id, field }
}

function durationProblems(duration: number): Problem[] {
  return DURATIONS.some((allowed) => allowed === duration) ? [] : [problemOf('unknownDuration', 'architecture', null, 'duration')]
}

// 리전의 수와 겹침, 요소가 가리키는 리전(SPEC-018)
function regionProblems({ regions, elements }: Architecture): Problem[] {
  const isRepeated = ({ id, code }: Region, index: number) => regions.slice(0, index).some((other) => other.id === id || other.code === code)
  const ids = new Set(regions.map(({ id }) => id))
  return [
    ...(regions.length < 1 || regions.length > MAX_REGIONS ? [problemOf('regionCount', 'architecture', null, 'regions')] : []),
    ...(regions.some(isRepeated) ? [problemOf('duplicateRegion', 'architecture', null, 'regions')] : []),
    ...elements.flatMap((element) => (isInRegion(element) && !ids.has(element.region) ? [problemOf('unknownRegion', 'element', element.id, 'region')] : [])),
  ]
}

// 클러스터의 값(SPEC-010). Deployment 가 없어도 본다(놓으면 바로 쓰이는 값이다)
function clusterProblems({ nodes }: ClusterSettings): Problem[] {
  const problems = nodeValues(nodes)
    .filter(([field, value]) => !isInRange(value, rangeOf(field)))
    .map(([field]) => problemOf('outOfRange', 'architecture', null, field))
  if (nodes.min > nodes.max) problems.push(problemOf('nodeMinAboveMax', 'architecture', null, 'nodes.min'))
  return problems
}

// 리전의 장애(SPEC-020). 길이가 null 이면 "끝까지"라 볼 것이 없다
function outageProblems({ start, length }: Outage, duration: number): Problem[] {
  return [
    ...(isInRange(start, rangeOf('outage.start')) && start <= duration ? [] : [problemOf('outOfRange', 'architecture', null, 'outage.start')]),
    ...(length === null || isInRange(length, rangeOf('outage.length')) ? [] : [problemOf('outOfRange', 'architecture', null, 'outage.length')]),
  ]
}

function duplicateIds(target: 'element' | 'connection', items: readonly { readonly id: string }[]): Problem[] {
  return items
    .filter((item, index) => items.findIndex((other) => other.id === item.id) < index)
    .map((item) => problemOf('duplicateId', target, item.id))
}

function elementProblems(element: SimElement, duration: number): Problem[] {
  const problems = settingValues(element)
    .filter(([field, value]) => !isInRange(value, rangeOf(field)))
    .map(([field]) => problemOf('outOfRange', 'element', element.id, field))
  if (element.kind === 'source' && !isLoadShape(element.settings.shape)) problems.push(unknownShape(element.id))
  if (element.kind === 'compute' && element.settings.autoscale !== null) {
    const { method, min, max } = element.settings.autoscale
    if (method === 'utilization' && min === 0) problems.push(problemOf('podMinZero', 'element', element.id, 'autoscale.min'))
    if (min > max) problems.push(problemOf('minAboveMax', 'element', element.id, 'autoscale.min'))
  }
  if (element.kind === 'compute' && element.settings.rollout !== null) {
    const { start, maxSurge, maxUnavailable } = element.settings.rollout
    if (isInRange(start, rangeOf('rollout.start')) && start > duration) problems.push(problemOf('outOfRange', 'element', element.id, 'rollout.start'))
    if (maxSurge === 0 && maxUnavailable === 0) problems.push(problemOf('rolloutStuck', 'element', element.id, 'rollout.maxSurge'))
  }
  return problems
}

// 타입으로는 넷뿐이지만 파일에서 온 값은 아닐 수 있다. 저장 형식을 읽는 쪽(format.ts)도 이 문제를 낸다
export function unknownShape(elementId: string): Problem {
  return problemOf('unknownShape', 'element', elementId, 'shape')
}

// 종류마다 범위를 볼 설정값. 자동 확장이나 배포가 꺼져 있거나 지금 방식에 없는 값도 본다(켜거나 방식을 바꾸면 쓰이는 값이다)
function settingValues(element: SimElement): readonly CheckedValue[] {
  switch (element.kind) {
    case 'source':
      return [['requestsPerSecond', element.settings.requestsPerSecond]]
    case 'loadBalancer':
      return [['limit', element.settings.limit]]
    case 'compute': {
      const { count, concurrency, workTime, requests, autoscale, rollout } = element.settings
      return [
        ['count', count],
        ['concurrency', concurrency],
        ['workTime', workTime],
        ['requests.cpu', requests.cpu],
        ['requests.memory', requests.memory],
        ...(autoscale === null ? [] : autoscaleValues(autoscale)),
        ...(rollout === null ? [] : rolloutValues(rollout)),
      ]
    }
    case 'queue':
      return [['maxWait', element.settings.maxWait]]
    case 'cache': {
      const { limit, workTime, hitRate } = element.settings
      return [
        ['limit', limit],
        ['workTime', workTime],
        ['hitRate', hitRate],
      ]
    }
    case 'db': {
      const { concurrency, workTime } = element.settings
      return [
        ['concurrency', concurrency],
        ['workTime', workTime],
      ]
    }
    case 'externalApi': {
      const { limitPerMinute, workTime } = element.settings
      return [
        ['limitPerMinute', limitPerMinute],
        ['workTime', workTime],
      ]
    }
    case 'dns':
      return [['healthCheck.threshold', element.settings.healthCheck.threshold]]
  }
}

function autoscaleValues(autoscale: AutoscaleSettings): readonly CheckedValue[] {
  return [
    ['autoscale.min', autoscale.min],
    ['autoscale.max', autoscale.max],
    ['autoscale.targetUtilization', autoscale.targetUtilization],
    ['autoscale.perPod', autoscale.perPod],
    ['autoscale.interval', autoscale.interval],
    ['autoscale.wakeInterval', autoscale.wakeInterval],
    ['autoscale.scaleDownWait', autoscale.scaleDownWait],
    ['autoscale.startupTime', autoscale.startupTime],
    ['autoscale.readyTime', autoscale.readyTime],
    ['autoscale.terminationTime', autoscale.terminationTime],
  ]
}

function rolloutValues({ start, maxSurge, maxUnavailable }: RolloutSettings): readonly CheckedValue[] {
  return [
    ['rollout.start', start],
    ['rollout.maxSurge', maxSurge],
    ['rollout.maxUnavailable', maxUnavailable],
  ]
}

function nodeValues(nodes: NodeSettings): readonly CheckedValue[] {
  return [
    ['nodes.min', nodes.min],
    ['nodes.max', nodes.max],
    ['nodes.callInterval', nodes.callInterval],
    ['nodes.startupTime', nodes.startupTime],
    ['nodes.emptyWait', nodes.emptyWait],
  ]
}

// NaN·무한대는 범위 밖이다
export function isInRange(value: number, range: Range): boolean {
  if (!Number.isFinite(value) || value < range.min || value > range.max) return false
  return !range.integer || Number.isInteger(value)
}

// 연결 하나의 짝 문제(가장 앞선 하나)와 범위 문제
function connectionProblems(
  connection: Connection,
  elementOf: ReadonlyMap<string, SimElement>,
  connections: readonly Connection[],
): Problem[] {
  const pairProblem = pairProblemOf(connection, elementOf, connections)
  const values: readonly CheckedValue[] = [
    ['share', connection.share],
    ['timeout', connection.timeout],
    ['retries', connection.retries],
    ['weight', connection.weight],
  ]
  return [
    ...(pairProblem === null ? [] : [pairProblem]),
    ...values
      .filter(([field, value]) => !isInRange(value, rangeOf(field)))
      .map(([field]) => problemOf('outOfRange', 'connection', connection.id, field)),
  ]
}

function pairProblemOf(
  connection: Connection,
  elementOf: ReadonlyMap<string, SimElement>,
  connections: readonly Connection[],
): Problem | null {
  const from = elementOf.get(connection.from)
  const to = elementOf.get(connection.to)
  if (from === undefined) return problemOf('unknownElement', 'connection', connection.id, 'from')
  if (to === undefined) return problemOf('unknownElement', 'connection', connection.id, 'to')
  if (connection.from === connection.to) return problemOf('selfConnection', 'connection', connection.id)
  if (!ALLOWED_TARGETS[from.kind].includes(to.kind)) return problemOf('pairNotAllowed', 'connection', connection.id)
  const first = connections.find((other) => other.from === connection.from && other.to === connection.to)
  if (first !== connection) return problemOf('duplicateConnection', 'connection', connection.id)
  if (from.kind === 'dns' && isInRegion(to)) {
    const firstInRegion = connections.find((other) => {
      const target = elementOf.get(other.to)
      return other.from === from.id && target !== undefined && isInRegion(target) && target.region === to.region
    })
    if (firstInRegion !== connection) return problemOf('regionTaken', 'connection', connection.id)
  }
  return null
}

// 순환을 이루는 연결: 뒤 요소에서 연결을 따라가 앞 요소로 돌아올 수 있는 연결
// 호출·넣기·꺼내기를 가리지 않는다. 자기 자신으로 가는 연결은 selfConnection 으로 따로 알린다
function cycleConnections(connections: readonly Connection[]): readonly Connection[] {
  const others = connections.filter((connection) => connection.from !== connection.to)
  return others.filter((connection) => canReach(connection.to, connection.from, others))
}

function canReach(start: string, goal: string, connections: readonly Connection[]): boolean {
  const seen = new Set([start])
  const stack = [start]
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (current === goal) return true
    for (const connection of connections) {
      if (connection.from === current && !seen.has(connection.to)) {
        seen.add(connection.to)
        stack.push(connection.to)
      }
    }
  }
  return false
}
