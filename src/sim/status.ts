// 문제 신호와 상태 (SPEC-001 "문제 신호와 상태", 결정 라·마)
// 한 걸음의 값(요소·큐)과 앞 걸음의 상태를 받아 요소마다 상태, 무너진 시각, 원인인지 따라 무너졌는지와
// 전체의 먼저 무너진 곳을 낸다. 배지 글자("밀림", "따라 무너짐")는 화면이 붙인다
import type { Architecture, SimElement } from './architecture'
import { topologyOf, type Topology } from './topology'

// 괜찮음 · 아슬아슬 · 무너짐
export type Status = 'ok' | 'warn' | 'down'

// 무너진 요소가 원인인지, 따라 무너졌으면 어느 원인을 따라 무너졌는지(기대는 요소 가운데 무너진 원인들의 id)
export type DownRole = { readonly role: 'cause' } | { readonly role: 'follow'; readonly causes: readonly string[] }

export type ElementStatus = {
  readonly status: Status
  readonly downAt: number | null // 무너짐이 된 걸음의 시각(초). 무너짐이 아니면 null
  readonly downRole: DownRole | null // 무너짐일 때만
}

export type Statuses = {
  readonly elements: ReadonlyMap<string, ElementStatus>
  readonly firstDown: string | null // 먼저 무너진 곳: 원인 가운데 가장 먼저 무너진 요소
}

// 상태를 가를 때 읽는 한 걸음의 값. step.ts 의 결과가 이 모양을 갖는다
export type ElementReading = {
  readonly utilization: number | null
  readonly rejected: number
  readonly timedOut: number
}

export type QueueReading = {
  readonly stored: number
  readonly waitTime: number | null // null = 끝이 없음
}

type Readings = {
  readonly elements: ReadonlyMap<string, ElementReading>
  readonly queues: ReadonlyMap<string, QueueReading>
}

export const OK: ElementStatus = { status: 'ok', downAt: null, downRole: null }
export const NO_STATUSES: Statuses = { elements: new Map(), firstDown: null }

const WARN_AT = 0.7 // 아슬아슬: 사용률 70% 이상
const DOWN_AT = 1 // 무너짐: 사용률 100% 이상
const RELEASE_BELOW = 0.9 // 풀림: 90% 아래. 큐는 기다려도 되는 시간의 90% 아래

// 보통 요소의 상태. 거절·타임아웃은 그 요소 자신의 것이다(뒤에서 거슬러 온 실패 비율은 보지 않는다)
// 한 번 무너진 요소는 사용률 90% 아래 + 거절·타임아웃 없음이 되어야 풀린다. 처리 한도가 없으면(null) 사용률로는 늘 괜찮음
export function judgeElement(reading: ElementReading, wasDown: boolean): Status {
  const utilization = reading.utilization ?? 0
  const failing = reading.rejected > 0 || reading.timedOut > 0
  const down = wasDown ? failing || utilization >= RELEASE_BELOW : failing || utilization >= DOWN_AT
  if (down) return 'down'
  return utilization >= WARN_AT ? 'warn' : 'ok'
}

// 큐의 상태. 대기 시간이 기다려도 되는 시간을 넘거나 끝이 없으면 무너짐, 쌓인 것이 있으면 아슬아슬
// 풀릴 때는 대기 시간이 기다려도 되는 시간의 90% 아래로 내려가야 한다(보통 요소처럼 경계에서 깜빡이지 않게)
// 쌓인 것이 늘고 있으면(growth > 0) 쌓인 것도 0 보다 크므로 "쌓인 것이 있으면"에 들어 있다. 빠지는 중인지는 화면이 growth 로 가린다
function judgeQueue(reading: QueueReading, maxWait: number, wasDown: boolean): Status {
  if (reading.stored === 0) return 'ok'
  const limit = wasDown ? maxWait * RELEASE_BELOW : maxWait
  const over = reading.waitTime === null || (wasDown ? reading.waitTime >= limit : reading.waitTime > limit)
  return over ? 'down' : 'warn'
}

// 한 걸음의 상태 전부
export function judgeStatuses(
  architecture: Architecture,
  readings: Readings,
  previous: Statuses,
  time: number,
  stopped: ReadonlySet<string> = new Set(), // 장애 중인 리전의 요소(SPEC-020). 판정하지 않는다: 무너져 있던 것도 풀리고, 장애가 끝나면 새로 판정한다
): Statuses {
  const topology = topologyOf(architecture)
  const wasDown = (id: string) => previous.elements.get(id)?.status === 'down'

  // 연결 방향 순서로 가른다. 큐는 꺼내는 요소보다 앞에 오므로, 꺼내는 요소 차례에 큐의 상태가 이미 있다
  const statuses = new Map<string, Status>()
  for (const element of topology.order) {
    statuses.set(element.id, stopped.has(element.id) ? 'ok' : statusOf(element, topology, readings, statuses, wasDown(element.id)))
  }

  // 무너진 요소마다 기대는 요소 가운데 무너진 것(연결 방향 순서대로). 비어 있으면 원인이다
  const down = topology.order.map(({ id }) => id).filter((id) => statuses.get(id) === 'down')
  const dependencies = dependenciesOf(topology)
  const downDependencies = new Map(down.map((id) => [id, down.filter((dep) => dependencies.get(id)?.has(dep))] as const))
  const isCause = (id: string) => downDependencies.get(id)?.length === 0

  const elements = new Map<string, ElementStatus>()
  for (const { id } of topology.order) {
    const status = statuses.get(id) ?? 'ok'
    if (status !== 'down') {
      elements.set(id, { ...OK, status })
      continue
    }
    // 앞 걸음에도 무너져 있었으면 그때의 시각을 잇는다. 원인이 바뀌어도 무너진 시각은 그대로다
    const downAt = wasDown(id) ? (previous.elements.get(id)?.downAt ?? time) : time
    const downRole: DownRole = isCause(id)
      ? { role: 'cause' }
      : { role: 'follow', causes: (downDependencies.get(id) ?? []).filter(isCause) }
    elements.set(id, { status, downAt, downRole })
  }

  return { elements, firstDown: firstDownOf(topology, elements) }
}

function statusOf(
  element: SimElement,
  topology: Topology,
  readings: Readings,
  decided: ReadonlyMap<string, Status>,
  wasDown: boolean,
): Status {
  if (element.kind === 'queue') {
    const queue = readings.queues.get(element.id)
    return queue ? judgeQueue(queue, element.settings.maxWait, wasDown) : 'ok'
  }
  const reading = readings.elements.get(element.id)
  if (!reading) return 'ok'

  // 큐 뒤의 요소(호출은 받지 않고 꺼내기만 함): 꺼내는 큐가 무너지면 무너짐, 아니면 사용률로 아슬아슬까지만
  // 꺼낸 양 ÷ 처리 한도는 1 을 넘지 않고 0.9999… 로 나올 수 있어 무너짐은 사용률로 가르지 않는다
  const inbound = topology.incoming(element.id)
  const dequeueOnly = inbound.length > 0 && inbound.every((connection) => topology.modeOf(connection) === 'dequeue')
  if (dequeueOnly) {
    if (inbound.some((connection) => decided.get(connection.from) === 'down')) return 'down'
    return (reading.utilization ?? 0) >= WARN_AT ? 'warn' : 'ok'
  }
  return judgeElement(reading, wasDown)
}

// 요소마다 기대는 요소(건너서 포함). 호출과 꺼내기는 앞이 뒤에 기댄다(큐는 꺼내 가는 요소에 기댄다). 넣기로는 기대지 않는다
function dependenciesOf(topology: Topology): Map<string, Set<string>> {
  const dependencies = new Map<string, Set<string>>()
  for (const element of [...topology.order].reverse()) {
    const found = new Set<string>()
    for (const connection of topology.outgoing(element.id)) {
      if (topology.modeOf(connection) === 'enqueue') continue
      found.add(connection.to)
      for (const further of dependencies.get(connection.to) ?? []) found.add(further)
    }
    dependencies.set(element.id, found)
  }
  return dependencies
}

// 먼저 무너진 곳: 원인 가운데 무너진 시각이 가장 이른 요소. 같으면 연결 방향 순서에서 뒤에 있는 쪽(뒤가 원인일 가능성이 크다)
function firstDownOf(topology: Topology, elements: ReadonlyMap<string, ElementStatus>): string | null {
  let first: { readonly id: string; readonly downAt: number } | null = null
  for (const { id } of topology.order) {
    const element = elements.get(id)
    if (element?.downRole?.role !== 'cause' || element.downAt === null) continue
    if (first === null || element.downAt <= first.downAt) first = { id, downAt: element.downAt }
  }
  return first?.id ?? null
}
