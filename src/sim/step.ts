// 한 걸음 (SPEC-001 "한 걸음"). 화면이 아는 것은 셋뿐이다:
//   createState(아키텍처) → 처음 상태, step(아키텍처, 상태) → 다음 상태, readResult(상태) → 결과
// 상태는 바꾸지 않고 새 값을 돌려준다. 난수와 진짜 시계를 쓰지 않아 같은 입력이면 같은 출력이다
import type { Architecture, Connection, ConnectionMode, SimElement } from './architecture'
import { capacityOf, handleInflow, outgoingRatios, workTimeOf, type OutgoingRatio } from './rules'
import { topologyOf, type Topology } from './topology'

// 걸음 크기(초). 되먹임이 출렁이면 이 값을 줄인다(스펙 기술 메모)
export const STEP_SECONDS = 0.05

// 요소 하나의 결과. 양은 초당, 대기열은 건수, 시간은 초, 사용률은 0~1(넘으면 1 위)
export type ElementResult = {
  readonly incoming: number // 들어오는 양
  readonly capacity: number | null // 처리 한도. null 은 한도 없음(발생원, 큐, 한 건에 걸리는 시간이 0 인 요소)
  readonly outgoing: number // 나가는 양(처리한 양)
  readonly queue: number // 대기열
  readonly rejected: number // 거절(대기열이 없는 종류)
  readonly timedOut: number // 타임아웃(대기열이 넘친 양)
  readonly responseTime: number // 대기열 ÷ 처리 한도 + 한 건에 걸리는 시간
  readonly utilization: number | null // 들어오는 양 ÷ 처리 한도. 한도가 없으면 null
  readonly count: number | null // 컴퓨트의 지금 개수. 다른 종류는 null
}

export type ConnectionResult = {
  readonly mode: ConnectionMode
  readonly flow: number // 흐르는 양(초당)
}

export type SimResult = {
  readonly time: number // 시각(초)
  readonly elements: ReadonlyMap<string, ElementResult>
  readonly connections: ReadonlyMap<string, ConnectionResult>
}

// 계산 중의 요소 상태: 결과에 한 건에 걸리는 시간(대기열 없는 값)을 더한 것
type ElementState = ElementResult & {
  readonly serviceTime: number
}

export type SimState = {
  readonly steps: number // 걸은 수. 시각은 걸은 수 × 걸음 크기(더해 가며 생기는 오차를 피한다)
  readonly elements: ReadonlyMap<string, ElementState>
  readonly connections: ReadonlyMap<string, ConnectionResult>
}

// 처음 상태: 흐름이 없고 대기열이 0 이다. 한 건에 걸리는 시간은 연결 방향의 끝에서부터 구해 둔다
export function createState(architecture: Architecture): SimState {
  const topology = topologyOf(architecture)
  const elements = new Map<string, ElementState>()
  for (const element of [...topology.order].reverse()) {
    const ratios = outgoingRatios(element, topology.outgoing(element.id))
    // 뒤 요소는 이미 구했다(끝에서부터 오므로)
    const serviceTime = serviceTimeOf(element, ratios, topology, (id) => elements.get(id))
    const count = countOf(element)
    const capacity = capacityOf(element, serviceTime, count ?? 0)
    elements.set(element.id, {
      incoming: 0,
      capacity,
      outgoing: 0,
      queue: 0,
      rejected: 0,
      timedOut: 0,
      responseTime: serviceTime,
      utilization: capacity === null ? null : 0,
      count,
      serviceTime,
    })
  }
  const connections = new Map(
    architecture.connections.map((connection) => [connection.id, { mode: topology.modeOf(connection), flow: 0 }] as const),
  )
  return { steps: 0, elements, connections }
}

// 한 걸음: 스펙 "한 걸음"의 1·2·4
export function step(architecture: Architecture, previous: SimState): SimState {
  const topology = topologyOf(architecture)
  const elements = new Map<string, ElementState>()
  const flows = new Map<string, number>()

  // 2. 발생원에서 시작해 연결 방향 순서로
  for (const element of topology.order) {
    const ratios = outgoingRatios(element, topology.outgoing(element.id))

    // 1. 한 건에 걸리는 시간과 처리 한도. 뒤 요소는 앞 걸음의 값을 쓴다
    const serviceTime = serviceTimeOf(element, ratios, topology, (id) => previous.elements.get(id))
    const count = countOf(element)
    const capacity = capacityOf(element, serviceTime, count ?? 0)

    const inbound = topology.incoming(element.id)
    const incoming = sum(inbound.map((connection) => flows.get(connection.id) ?? 0))
    const handled = handleInflow(element, {
      incoming,
      capacity,
      waitLimit: waitLimitOf(inbound, topology),
      queue: previous.elements.get(element.id)?.queue ?? 0,
      stepSeconds: STEP_SECONDS,
    })

    for (const { connection, ratio } of ratios) {
      flows.set(connection.id, flowOf(topology.modeOf(connection), handled.outgoing, ratio))
    }

    // 4. 응답 시간
    elements.set(element.id, {
      ...handled,
      incoming,
      capacity,
      responseTime: waitTimeOf(handled.queue, capacity) + serviceTime,
      utilization: utilizationOf(incoming, capacity, handled.queue),
      count,
      serviceTime,
    })
  }

  const connections = new Map(
    architecture.connections.map(
      (connection) => [connection.id, { mode: topology.modeOf(connection), flow: flows.get(connection.id) ?? 0 }] as const,
    ),
  )
  return { steps: previous.steps + 1, elements, connections }
}

// 상태에서 화면이 읽을 결과를 꺼낸다
export function readResult(state: SimState): SimResult {
  const elements = new Map<string, ElementResult>()
  for (const [id, element] of state.elements) {
    elements.set(id, {
      incoming: element.incoming,
      capacity: element.capacity,
      outgoing: element.outgoing,
      queue: element.queue,
      rejected: element.rejected,
      timedOut: element.timedOut,
      responseTime: element.responseTime,
      utilization: element.utilization,
      count: element.count,
    })
  }
  return { time: state.steps * STEP_SECONDS, elements, connections: new Map(state.connections) }
}

// 한 건에 걸리는 시간 = 자기 일 시간 + (나가는 호출마다: 비율 × 그 호출에 걸리는 시간)
// 넣기는 큐에 넣고 바로 끝나므로 더하지 않는다
function serviceTimeOf(
  element: SimElement,
  ratios: readonly OutgoingRatio[],
  topology: Topology,
  downstreamOf: (id: string) => ElementState | undefined,
): number {
  const calls = ratios.filter(({ connection }) => topology.modeOf(connection) === 'call')
  return workTimeOf(element) + sum(calls.map(({ connection, ratio }) => ratio * callTime(connection, downstreamOf(connection.to))))
}

// 호출에 걸리는 시간. 뒤 요소의 값을 읽는 자리는 여기 하나다
// 지금은 뒤 요소가 밀리지 않는다고 보고 한 건에 걸리는 시간(대기열 없는 값)을 쓴다
// #18: 뒤 요소의 응답 시간(대기열 포함)으로 바꾸고 연결의 타임아웃에서 자른다
function callTime(_connection: Connection, downstream: ElementState | undefined): number {
  return downstream?.serviceTime ?? 0
}

// 컴퓨트의 지금 개수. 지금은 설정값의 개수와 같다(#19 의 자동 확장이 상태에서 바꾼다)
function countOf(element: SimElement): number | null {
  return element.kind === 'compute' ? element.settings.count : null
}

// 기다림 한계 = 들어오는 호출의 타임아웃 가운데 가장 짧은 것
// 들어오는 호출이 없으면 0: 대기열을 쌓지 않는다(호출로 기다리는 쪽이 없다)
function waitLimitOf(inbound: readonly Connection[], topology: Topology): number {
  const timeouts = inbound.filter((connection) => topology.modeOf(connection) === 'call').map((connection) => connection.timeout)
  return timeouts.length > 0 ? Math.min(...timeouts) : 0
}

// 호출은 나가는 양 × 비율(#18 에서 재시도 배수를 곱한다), 넣기는 나가는 양 × 비율
// 꺼내기는 #18 에서 정한다. 지금은 0
function flowOf(mode: ConnectionMode, outgoing: number, ratio: number): number {
  return mode === 'dequeue' ? 0 : outgoing * ratio
}

// 대기열 때문에 더 기다리는 시간. 한도가 없거나 0 이면 대기열도 0 이라 0 이다
function waitTimeOf(queue: number, capacity: number | null): number {
  if (capacity === null || capacity === 0) return 0
  return queue / capacity
}

// 사용률 = 들어오는 양 ÷ 처리 한도. 대기열이 쌓여 있으면 1 아래로 보이지 않는다
// 한도가 0 이면 들어오는 것이 있을 때 1(가득 참), 없을 때 0 으로 둔다
function utilizationOf(incoming: number, capacity: number | null, queue: number): number | null {
  if (capacity === null) return null
  if (capacity === 0) return incoming > 0 ? 1 : 0
  const utilization = incoming / capacity
  return queue > 0 ? Math.max(utilization, 1) : utilization
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0)
}
