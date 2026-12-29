// 한 걸음 (SPEC-001 "한 걸음"). 화면이 아는 것은 셋뿐이다:
//   createState(아키텍처) → 처음 상태, step(아키텍처, 상태) → 다음 상태, readResult(상태) → 결과
// 계산 고리는 하나 더 쓴다: withoutRemoved(아키텍처, 상태) → 지운 요소를 잊은 상태(걸음 없이 지웠다 되돌릴 때)
// 바꾼 흔적(SPEC-015)도 하나 더 쓴다: withoutWaiting(아키텍처, 상태) → 대기열에서 기다리던 것을 비운 상태(걸음의 계산은 그대로다)
// "지금 배포"(SPEC-024)도 고리만 쓴다: withRollout(상태, 요소 id) → 다음 걸음에 배포가 시작할 상태
// 걸음마다의 일(SPEC-023)도 고리만 쓴다: readHappenings(상태) → 그 상태를 만든 걸음에 클러스터에 일어난 일. 결과(SimResult)는 프레임마다 하나라 거기 실으면 사이의 걸음이 빠진다
// 상태는 바꾸지 않고 새 값을 돌려준다. 난수와 진짜 시계를 쓰지 않아 같은 입력이면 같은 출력이다
import { isInRegion, type Architecture, type Connection, type ConnectionMode, type SimElement } from './architecture'
import { initialClusters, nextClusters, withoutDeployments, type ClusterStates } from './autoscale'
import { callOutcome, combineFailures, downstreamFailureOf, ownFailureOf, waitLimitOf, type CallOutcome, type Downstream } from './calls'
import type { ClusterResult, Clock } from './cluster'
import type { Happening } from './happenings'
import { healthsAt, outagesAt, regionClock, type RegionHealths } from './outage'
import type { Route, RouteRatios } from './routes'
import type { RolloutReading } from './rollout'
import { capacityOf, handleInflow, outgoingRatios, workTimeOf, type OutgoingRatio } from './rules'
import { sourceRateAt } from './shape'
import { judgeStatuses, NO_STATUSES, OK, type DownRole, type Statuses, type Status } from './status'
import { topologyOf, type Topology } from './topology'

// 걸음 크기(초). 되먹임이 출렁이면 이 값을 줄인다(스펙 기술 메모)
export const STEP_SECONDS = 0.05

// 요소 하나의 결과. 양은 초당, 대기열은 건수, 시간은 초, 사용률은 0~1(넘으면 1 위)
// 큐 요소는 들어오는 양 = 넣는 양, 나가는 양 = 꺼내 가는 양, 대기열 = 쌓인 것이다(자세한 값은 SimResult.queues)
export type ElementResult = {
  readonly incoming: number // 들어오는 양. 큐에서 꺼내는 요소는 꺼낸 양을 더한다
  readonly capacity: number | null // 처리 한도. null 은 한도 없음(발생원, 큐, 한 건에 걸리는 시간이 0 인 요소)
  readonly outgoing: number // 나가는 양(처리한 양)
  readonly queue: number // 대기열
  readonly rejected: number // 거절(대기열이 없는 종류)
  readonly timedOut: number // 타임아웃(대기열이 넘친 양)
  readonly serviceTime: number // 한 건에 걸리는 시간 = 자기 일 + 호출한 뒤 요소를 기다린 시간(대기열에서 기다린 시간은 뺀 값)
  readonly responseTime: number // 대기열 ÷ 처리 한도 + 한 건에 걸리는 시간
  readonly utilization: number | null // 들어오는 양 ÷ 처리 한도. 한도가 없으면 null
  readonly failureRate: number // 실패 비율(0~1) = 자기 거절·타임아웃 + 뒤 요소에서 거슬러 온 실패
  readonly count: number | null // 컴퓨트의 지금 개수. EKS 는 준비되어 받는(Running 1/1) 파드 수. 다른 종류는 null
  readonly starting: number | null // 뜨는 중인(ContainerCreating) 파드 수. 지금 개수에는 들지 않는다. Lambda 면 0, 다른 종류는 null
  readonly notReady: number | null // 떴지만 준비 전인(Running 0/1) 파드 수. 나머지는 starting 과 같다
  readonly unplaced: number | null // 자리 없는 파드 수(Pending). Deployment(EKS)가 아니면 null
  readonly terminating: number | null // 지워지는 중인(Terminating) 파드 수. replicas(위의 넷을 더한 것)에 들지 않는다. Deployment(EKS)가 아니면 null
  readonly canGrow: boolean // 늘어날 것이 남아 있는가(SPEC-006 "늘리는 동안의 표시"). Deployment 가 아니면 false
  readonly rollout: RolloutReading | null // 진행 중이거나 마지막으로 끝난 배포(SPEC-024). 배포한 적이 없거나 Deployment 가 아니면 null
  readonly status: Status // 괜찮음 · 아슬아슬 · 무너짐 (status.ts)
  readonly downAt: number | null // 무너짐이 된 시각(초). 무너짐이 아니면 null
  readonly downRole: DownRole | null // 무너짐일 때만: 원인, 또는 따라 무너짐과 따라간 원인들
}

export type ConnectionResult = {
  readonly mode: ConnectionMode
  readonly flow: number // 흐르는 양(초당). 호출은 재시도 배수를 곱한 양, 꺼내기는 꺼낸 양
}

// 큐 요소의 결과. #20 이 상태(쌓인 것이 늘면 아슬아슬, 대기 시간이 기다려도 되는 시간을 넘으면 무너짐)를 여기서 읽는다
export type QueueResult = {
  readonly stored: number // 쌓인 것(건)
  readonly incoming: number // 넣는 양(초당)
  readonly outgoing: number // 꺼내 가는 양(초당). 꺼내기 연결에 흐르는 양의 합
  readonly returned: number // 꺼냈다가 뒤에서 실패해 그대로 남은 양(초당). 꺼내 가는 양에 들어 있다
  readonly growth: number // 쌓인 것이 늘어나는 속도(초당). 줄면 음수
  // 대기 시간(초) = 쌓인 것 ÷ 빠져나가는 속도(꺼내 가는 양 − 남은 양)
  // 쌓인 것이 0 이면 0, 쌓였는데 빠져나가는 것이 없으면(꺼내는 요소가 없거나 모두 실패) null = 끝이 없음
  readonly waitTime: number | null
}

// Route 53 을 지나는 길 하나의 결과(SPEC-019): 한 사용자가 한 리전으로 얼마나 가는가
export type RouteResult = {
  readonly source: string // 사용자(요소 id)
  readonly connection: string // Route 53 에서 나가는 연결(id)
  readonly region: string // 가는 리전(id)
  readonly ratio: number // 이 사용자가 그 Route 53 에 묻는 것 가운데 이리로 가는 몫(0~1)
  readonly flow: number // 흐르는 양(초당, 재시도까지)
}

// 발생원의 결과: 사용자가 겪는 값
export type SourceResult = {
  readonly responseTime: number // 발생원이 부른 호출에 걸리는 시간(나가는 호출이 여럿이면 몫 × 시간의 합)
  readonly errorRate: number // 끝내 실패한 비율
}

export type SimResult = {
  readonly time: number // 시각(초)
  readonly elements: ReadonlyMap<string, ElementResult>
  readonly connections: ReadonlyMap<string, ConnectionResult>
  readonly queues: ReadonlyMap<string, QueueResult> // 큐 요소마다
  readonly sources: ReadonlyMap<string, SourceResult> // 발생원마다
  readonly routes: readonly RouteResult[] // Route 53 을 지나는 길마다. 사용자의 연결 차례, 그 안에서 리전을 이은 차례이고 몫이 0 인 길도 있다
  readonly firstDown: string | null // 먼저 무너진 곳(요소 id). 무너진 요소가 없으면 null
  // 리전 장애(SPEC-020). 둘 다 시각의 함수에서 바로 나온다(outage.ts)
  readonly outages: ReadonlySet<string> // 지금 장애 중인 리전(id)
  readonly health: ReadonlyMap<string, RegionHealths> // Route 53(요소 id)마다, 이은 리전(id)마다의 건강함. 상태 확인이 꺼져 있으면 늘 건강함이다
  // 리전(id)마다 그 클러스터의 노드와 거기 놓인 파드(SPEC-010·018). Deployment 가 없는 리전은 들어 있지 않다. 모습이 그대로인 걸음에는 앞 걸음과 같은 ClusterResult 다
  readonly clusters: ReadonlyMap<string, ClusterResult>
  readonly requestedRollouts: ReadonlySet<string> // "지금 배포"를 눌러 다음 걸음을 기다리는 Deployment(요소 id). 장애 중인 리전의 것은 끝날 때까지 기다린다
}

// 계산 중의 요소 상태: 결과의 흐름 값. 문제 신호와 상태는 SimState.statuses 에 따로 둔다
type ElementState = Omit<ElementResult, 'status' | 'downAt' | 'downRole'>

export type SimState = {
  readonly steps: number // 걸은 수. 시각은 걸은 수 × 걸음 크기(더해 가며 생기는 오차를 피한다)
  readonly elements: ReadonlyMap<string, ElementState>
  readonly connections: ReadonlyMap<string, ConnectionResult>
  readonly queues: ReadonlyMap<string, QueueResult>
  readonly sources: ReadonlyMap<string, SourceResult>
  readonly routes: readonly RouteResult[]
  // 리전마다 클러스터의 파드·노드와 Deployment 마다의 마지막 확인(autoscale.ts). 결과에는 그 가운데 result 와 reading 만 나간다
  readonly clusters: ClusterStates
  // 결과에만 나간다. 다음 걸음은 읽지 않고 제 시각에서 새로 구한다(SPEC-020)
  readonly outages: ReadonlySet<string>
  readonly health: ReadonlyMap<string, RegionHealths>
  // 장애로 멈춘 요소마다 이번 걸음에 온 양(초당). 모두 실패한다. elements 에는 멈추기 전의 값이 그대로 있어, 장애가 끝난 걸음이 거기서 잇는다
  readonly stopped: ReadonlyMap<string, number>
  readonly requestedRollouts: ReadonlySet<string> // SimResult 의 것과 같다
  readonly statuses: Statuses // 문제 신호와 상태. 다음 걸음이 앞 걸음에 무너져 있었는지(풀리는 조건)와 무너진 시각을 여기서 읽는다
}

type Reading = Pick<ElementResult, 'count' | 'starting' | 'notReady' | 'unplaced' | 'terminating' | 'canGrow' | 'rollout'>

// 컴퓨트가 아닌 요소
const NO_READING: Reading = { count: null, starting: null, notReady: null, unplaced: null, terminating: null, canGrow: false, rollout: null }

const EMPTY_QUEUE: QueueResult = { stored: 0, incoming: 0, outgoing: 0, returned: 0, growth: 0, waitTime: 0 }

// 처음 상태(시각 0): 아직 걷지 않아 흐름이 없고 대기열이 0 이다. 발생원의 나가는 양만 시각 0 의 양이다(SPEC-005)
// 한 건에 걸리는 시간은 연결 방향의 끝에서부터 구해 둔다
export function createState(architecture: Architecture): SimState {
  const topology = topologyOf(architecture)
  const elements = new Map<string, ElementState>()
  const clusters = initialClusters(architecture, clocksAt(architecture, 0))
  const ratios = topology.routes.ratiosAt(0)
  for (const element of [...topology.order].reverse()) {
    // 뒤 요소는 이미 구했다(끝에서부터 오므로). 응답 시간은 한 건에 걸리는 시간, 실패는 0 이다
    const calls = callsOf(element, topology, ratios, (id) => elements.get(id))
    const serviceTime = serviceTimeOf(element, calls)
    const reading = readingOf(element, clusters)
    const capacity = capacityOf(element, serviceTime, reading.count ?? 0)
    elements.set(element.id, {
      incoming: 0,
      capacity,
      outgoing: element.kind === 'source' ? sourceRateAt(element.settings, architecture.duration, 0) : 0,
      queue: 0,
      rejected: 0,
      timedOut: 0,
      responseTime: serviceTime,
      utilization: capacity === null ? null : 0,
      failureRate: 0,
      ...reading,
      serviceTime,
    })
  }
  const connections = new Map(
    architecture.connections.map((connection) => [connection.id, { mode: topology.modeOf(connection), flow: 0 }] as const),
  )
  const queues = new Map(
    architecture.elements.filter((element) => element.kind === 'queue').map((element) => [element.id, EMPTY_QUEUE] as const),
  )
  const outages = outagesAt(architecture, 0)
  return {
    steps: 0,
    elements,
    connections,
    queues,
    sources: sourcesOf(architecture, elements),
    routes: topology.routes.all.map((route) => routeResultOf(route, ratios, 0)),
    clusters,
    outages,
    health: healthsAt(architecture, 0),
    stopped: new Map([...stoppedIn(architecture, outages)].map((id) => [id, 0] as const)),
    requestedRollouts: NONE,
    statuses: judgeStatuses(architecture, { elements, queues }, NO_STATUSES, 0),
  }
}

// 한 걸음: 스펙 "한 걸음"의 1~7. 6 자동 확장은 걸음의 처음에 리전마다 클러스터 전체를 한 번, 앞 걸음의 사용률·쌓인 건수·처리 중인 건수로 맞춘다(autoscale.ts)
//
// 도는 중에 아키텍처가 바뀌어도(새 객체) 상태는 요소·연결 id 로 이어진다. 새 요소는 처음 상태(대기열·쌓인 것 0)로
// 시작하고, 빠진 요소의 상태는 이번 걸음의 상태에 넣지 않아 사라진다
//
// 큐는 이번 걸음 안에서 맞춘다. 연결 방향 순서에서 큐는 넣는 요소보다 뒤, 꺼내는 요소보다 앞에 온다
//   - 큐 차례: 꺼낼 수 있는 것 = 앞 걸음의 쌓인 것 + 이번 걸음에 넣은 것
//   - 꺼내는 요소 차례: 남는 한도만큼 덜어 간다. 그 요소의 뒤에서 실패할 몫(앞 걸음의 실패 비율로 정한다)은 큐로 되돌린다
//   - 모든 요소를 지난 뒤: 큐의 쌓인 것 = 덜어 가고 남은 것 + 되돌아온 것
//
// 장애 중인 리전(SPEC-020)의 요소는 건너뛴다: 앞 걸음의 값을 그대로 넘기고, 그리로 가는 호출과 넣기는 모두 바로 실패한다.
// 앞 걸음의 값이 아니라 이번 걸음의 시각으로 정하므로, 시작하는 걸음부터 실패하고 끝나는 걸음부터 다시 받는다
export function step(architecture: Architecture, previous: SimState): SimState {
  const topology = topologyOf(architecture)
  const elements = new Map<string, ElementState>()
  const flows = new Map<string, number>()
  const routeFlows = new Map<Route, number>()
  const available = new Map<string, number>() // 큐마다 이번 걸음에 꺼낼 수 있는 것(건)
  const returned = new Map<string, number>() // 큐마다 꺼냈다가 실패해 되돌아온 양(초당)
  const steps = previous.steps + 1
  // 이번 걸음의 시각은 걸음의 끝이다: 결과의 시각(readResult)과 같아, 결과에 보이는 양이 늘 그 시각의 양이다(SPEC-005)
  const time = steps * STEP_SECONDS
  const outages = outagesAt(architecture, time)
  const stoppedIds = stoppedIn(architecture, outages)
  const stopped = new Map<string, number>()
  const ratios = topology.routes.ratiosAt(time)
  let initial: SimState | null = null // 장애 동안 놓은 요소의 처음 상태
  const keptOf = (id: string) => previous.elements.get(id) ?? (initial ??= createState(architecture)).elements.get(id)

  // 6. 자동 확장. Deployment 가 같은 노드를 나눠 쓰므로 요소를 하나씩 지나기 전에 한꺼번에 맞춘다(보는 것이 모두 앞 걸음의 값이다)
  const clusters = nextClusters(architecture, previous.clusters, clocksAt(architecture, steps), (element) => ({
    utilization: previous.elements.get(element.id)?.utilization ?? null,
    backlog: backlogOf(element, topology, previous),
    inFlight: inFlightOf(previous.elements.get(element.id)),
    rolloutRequested: previous.requestedRollouts.has(element.id),
  }), outages)

  // 2. 발생원에서 시작해 연결 방향 순서로
  for (const element of topology.order) {
    const inbound = topology.incoming(element.id)
    const pushed = inbound.filter((connection) => topology.modeOf(connection) !== 'dequeue')
    const pulled = inbound.filter((connection) => topology.modeOf(connection) === 'dequeue')
    // 호출과 넣기로 들어오는 양. 꺼내기는 이 요소가 아래에서 정한다
    const pushedIn = sum(pushed.map((connection) => flows.get(connection.id) ?? 0))

    if (stoppedIds.has(element.id)) {
      const kept = keptOf(element.id)
      if (kept) elements.set(element.id, kept)
      stopped.set(element.id, pushedIn)
      continue
    }

    if (element.kind === 'queue') {
      available.set(element.id, (previous.queues.get(element.id)?.stored ?? 0) + pushedIn * STEP_SECONDS)
      continue // 큐의 결과는 꺼내는 요소까지 지난 뒤에 맞춘다
    }

    // 1. 한 건에 걸리는 시간과 처리 한도. 뒤 요소는 앞 걸음의 값을 쓴다
    const calls = callsOf(element, topology, ratios, (id) => (stoppedIds.has(id) ? FAILED_AT_ONCE : previous.elements.get(id)))
    const enqueues = enqueuesOf(element, topology)
    const serviceTime = serviceTimeOf(element, calls)
    const reading = readingOf(element, clusters)
    const capacity = capacityOf(element, serviceTime, reading.count ?? 0)

    const handled = handleInflow(element, {
      incoming: pushedIn,
      capacity,
      waitLimit: waitLimitOf(callsInto(inbound, topology, ratios)),
      queue: previous.elements.get(element.id)?.queue ?? 0,
      stepSeconds: STEP_SECONDS,
      time,
      duration: architecture.duration,
    })

    // 5. 처리한 한 건이 뒤에서 끝내 실패하는 비율
    const lost = sum(enqueues.filter(({ connection }) => stoppedIds.has(connection.to)).map(({ ratio }) => ratio))
    const downstreamFailure = Math.min(1, downstreamFailureOf(calls) + lost)

    // 3. 큐에서 꺼내기: 호출로 들어온 것을 먼저 처리하고 남는 한도만큼
    const spare = capacity === null ? null : Math.max(0, capacity - handled.outgoing)
    const dequeued = takeFromQueues(pulled, spare, available, flows)
    for (const connection of pulled) {
      const taken = flows.get(connection.id) ?? 0
      returned.set(connection.from, (returned.get(connection.from) ?? 0) + taken * downstreamFailure)
    }

    const incoming = pushedIn + dequeued
    const outgoing = handled.outgoing + dequeued
    for (const { connection, ratio, outcome, route } of calls) {
      const flow = outgoing * ratio * outcome.multiplier
      if (route === null) {
        flows.set(connection.id, flow)
        continue
      }
      // 한 연결을 여러 길이 같이 지난다: 사용자의 연결은 리전마다, Route 53 의 연결은 사용자마다
      for (const { id } of [route.front, route.back]) flows.set(id, (flows.get(id) ?? 0) + flow)
      routeFlows.set(route, flow)
    }
    for (const { connection, ratio } of enqueues) flows.set(connection.id, outgoing * ratio)

    // 4. 응답 시간, 5. 실패 비율
    const ownFailure = ownFailureOf(handled.rejected + handled.timedOut, incoming)
    elements.set(element.id, {
      ...handled,
      incoming,
      outgoing,
      capacity,
      responseTime: waitTimeOf(handled.queue, capacity) + serviceTime,
      utilization: utilizationOf(incoming, capacity, handled.queue),
      failureRate: combineFailures(ownFailure, downstreamFailure),
      ...reading,
      serviceTime,
    })
  }

  // 큐 맞추기: 덜어 가고 남은 것 + 실패해 되돌아온 것
  const queues = new Map<string, QueueResult>()
  for (const element of topology.order) {
    if (element.kind !== 'queue') continue
    if (stoppedIds.has(element.id)) {
      queues.set(element.id, { ...(previous.queues.get(element.id) ?? EMPTY_QUEUE), incoming: stopped.get(element.id) ?? 0, outgoing: 0, returned: 0, growth: 0 })
      continue
    }
    const inbound = topology.incoming(element.id).map((connection) => flows.get(connection.id) ?? 0)
    const outbound = topology.outgoing(element.id).map((connection) => flows.get(connection.id) ?? 0)
    const result = settleQueue({
      before: previous.queues.get(element.id)?.stored ?? 0,
      left: available.get(element.id) ?? 0,
      incoming: sum(inbound),
      outgoing: sum(outbound),
      returned: returned.get(element.id) ?? 0,
    })
    queues.set(element.id, result)
    elements.set(element.id, queueElementState(result))
  }

  const connections = new Map(
    architecture.connections.map(
      (connection) => [connection.id, { mode: topology.modeOf(connection), flow: flows.get(connection.id) ?? 0 }] as const,
    ),
  )
  return {
    steps,
    elements,
    connections,
    queues,
    sources: sourcesOf(architecture, elements),
    routes: topology.routes.all.map((route) => routeResultOf(route, ratios, routeFlows.get(route) ?? 0)),
    clusters,
    outages,
    health: healthsAt(architecture, time),
    stopped,
    requestedRollouts: previous.requestedRollouts.size === 0 ? NONE : new Set([...previous.requestedRollouts].filter((id) => stoppedIds.has(id))),
    statuses: judgeStatuses(architecture, { elements, queues }, previous.statuses, time, stoppedIds),
  }
}

// 아키텍처에 없는 요소의 상태를 뺀다. 빠진 것이 없으면 받은 상태 그대로다
// 걸음이 하는 일과 같지만, 걸음 사이에 지웠다가 되돌리면 걸음은 지운 것을 모르므로 고친 때에 바로 뺀다.
// 먼저 무너진 곳이 빠졌으면 다음 걸음이 다시 정할 때까지 없음이다
export function withoutRemoved(architecture: Architecture, state: SimState): SimState {
  const ids = new Set(architecture.elements.map(({ id }) => id))
  if ([...state.elements.keys()].every((id) => ids.has(id))) return state

  function kept<T>(values: ReadonlyMap<string, T>): Map<string, T> {
    return new Map([...values].filter(([id]) => ids.has(id)))
  }
  const { elements, firstDown } = state.statuses
  const connectionIds = new Set(architecture.connections.map(({ id }) => id))
  return {
    ...state,
    elements: kept(state.elements),
    queues: kept(state.queues),
    sources: kept(state.sources),
    routes: state.routes.filter(({ source, connection }) => ids.has(source) && connectionIds.has(connection)),
    clusters: withoutDeployments(state.clusters, ids, clocksAt(architecture, state.steps)),
    outages: outagesAt(architecture, state.steps * STEP_SECONDS),
    health: healthsAt(architecture, state.steps * STEP_SECONDS),
    stopped: kept(state.stopped),
    requestedRollouts: new Set([...state.requestedRollouts].filter((id) => ids.has(id))),
    statuses: { elements: kept(elements), firstDown: firstDown !== null && ids.has(firstDown) ? firstDown : null },
  }
}

// 요소의 대기열을 비우고, 기다리느라 늘어난 시간을 기다림이 없을 때의 것으로 되돌린 상태. 큐 요소에 쌓인 것과 파드 · 노드 · 시각은 그대로다.
// 여기서 한 걸음 가면 대기열을 비우느라 잠깐 많이 흐르는 것 없이, 그 구성에 지금 트래픽이 흐르려는 양이 나온다
export function withoutWaiting(architecture: Architecture, state: SimState): SimState {
  const elements = new Map<string, ElementState>()
  for (const [id, idle] of createState(architecture).elements) {
    const { serviceTime } = idle
    elements.set(id, { ...(state.elements.get(id) ?? idle), queue: 0, serviceTime, responseTime: serviceTime })
  }
  return { ...state, elements }
}

// "지금 배포"(SPEC-024): 다음 걸음에 그 Deployment(요소 id)의 배포를 시작하라. 진행 중이면 그 걸음이 받지 않는다
export function withRollout(state: SimState, id: string): SimState {
  return { ...state, requestedRollouts: new Set([...state.requestedRollouts, id]) }
}

// 상태에서 화면이 읽을 결과를 꺼낸다
export function readResult(state: SimState): SimResult {
  const elements = new Map<string, ElementResult>()
  for (const [id, before] of state.elements) {
    const arrived = state.stopped.get(id)
    const element = arrived === undefined ? before : stoppedElementOf(before, arrived)
    elements.set(id, {
      incoming: element.incoming,
      capacity: element.capacity,
      outgoing: element.outgoing,
      queue: element.queue,
      rejected: element.rejected,
      timedOut: element.timedOut,
      serviceTime: element.serviceTime,
      responseTime: element.responseTime,
      utilization: element.utilization,
      failureRate: element.failureRate,
      count: element.count,
      starting: element.starting,
      notReady: element.notReady,
      unplaced: element.unplaced,
      terminating: element.terminating,
      canGrow: element.canGrow,
      rollout: element.rollout,
      ...(state.statuses.elements.get(id) ?? OK),
    })
  }
  return {
    time: state.steps * STEP_SECONDS,
    elements,
    connections: new Map(state.connections),
    queues: new Map(state.queues),
    sources: new Map(state.sources),
    routes: state.routes,
    firstDown: state.statuses.firstDown,
    outages: state.outages,
    health: state.health,
    clusters: new Map([...state.clusters].map(([region, { result }]) => [region, result])),
    requestedRollouts: state.requestedRollouts,
  }
}

// 그 상태를 만든 걸음에 일어난 일, 리전(id)마다. 일이 있던 리전만 있다
export type Happenings = ReadonlyMap<string, readonly Happening[]>

const NO_HAPPENINGS: Happenings = new Map()

export function readHappenings({ clusters }: SimState): Happenings {
  let found: Map<string, readonly Happening[]> | null = null
  for (const [region, { happenings }] of clusters) if (happenings.length > 0) found = (found ?? new Map<string, readonly Happening[]>()).set(region, happenings)
  return found ?? NO_HAPPENINGS
}

// 장애로 멈춘 요소의 결과: 온 것(arrived)은 모두 실패하고 나가는 것이 없다. 대기열과 파드의 수는 멈춘 그대로이고 늘어나지 않는다
function stoppedElementOf(before: ElementState, arrived: number): ElementState {
  return {
    ...before,
    incoming: arrived,
    outgoing: 0,
    rejected: 0,
    timedOut: 0,
    serviceTime: 0,
    responseTime: 0,
    utilization: before.capacity === null ? null : 0,
    failureRate: 1,
    canGrow: false,
  }
}

// 장애로 멈춘 요소가 부르는 쪽에 돌려주는 것: 기다리지 않고 모두 실패
const FAILED_AT_ONCE: Downstream = { responseTime: 0, serviceTime: 0, failureRate: 1 }

// 장애 중인 리전에 든 요소(id)
function stoppedIn({ elements }: Architecture, outages: ReadonlySet<string>): ReadonlySet<string> {
  if (outages.size === 0) return NONE
  return new Set(elements.filter((element) => isInRegion(element) && outages.has(element.region)).map(({ id }) => id))
}

const NONE: ReadonlySet<string> = new Set()

// route: Route 53 을 지나는 호출의 길. 바로 부르면 null
type Call = OutgoingRatio & { readonly outcome: CallOutcome; readonly route: Route | null }

// 나가는 호출마다 몫과 결과. 뒤 요소의 앞 걸음 값(응답 시간·실패 비율)을 읽는 자리는 여기 하나다
// 뒤 요소가 아직 없으면(처음 상태를 만들 때 놓친 경우) 응답 시간 0·실패 0 으로 본다
// Route 53 으로 가는 호출은 길마다 하나씩, 그 끝의 요소를 바로 부르는 것으로 편다(SPEC-019). 그래서 Route 53 자신은 부르는 것이 없다
function callsOf(element: SimElement, topology: Topology, ratios: RouteRatios, downstreamOf: (id: string) => Downstream | undefined): Call[] {
  if (element.kind === 'dns') return []
  const outcomeOf = (connection: Connection, to: string, latency: number) => {
    const { responseTime = 0, serviceTime = 0, failureRate = 0 } = downstreamOf(to) ?? {}
    return callOutcome(connection, { responseTime, serviceTime, failureRate }, latency)
  }
  return outgoingRatios(element, topology.outgoing(element.id))
    .filter(({ connection }) => topology.modeOf(connection) === 'call')
    .flatMap(({ connection, ratio }): Call[] => {
      if (!topology.isDns(connection.to)) return [{ connection, ratio, outcome: outcomeOf(connection, connection.to, topology.latencyOf(connection)), route: null }]
      return topology.routes.all
        .filter(({ front }) => front === connection)
        .map((route) => ({ connection, ratio: ratio * (ratios.get(route) ?? 0), outcome: outcomeOf(connection, route.back.to, route.latency), route }))
    })
}

function routeResultOf(route: Route, ratios: RouteRatios, flow: number): RouteResult {
  return { source: route.source, connection: route.back.id, region: route.region, ratio: ratios.get(route) ?? 0, flow }
}

// 나가는 넣기마다 몫. 넣기는 큐에 넣고 바로 끝나서 한 건에 더해지지 않고, 실패도 돌아오지 않는다(장애 중인 리전의 큐에 넣는 것만 실패한다, SPEC-020)
function enqueuesOf(element: SimElement, topology: Topology): OutgoingRatio[] {
  return outgoingRatios(element, topology.outgoing(element.id)).filter(
    ({ connection }) => topology.modeOf(connection) === 'enqueue',
  )
}

// 한 건에 걸리는 시간 = 자기 일 시간 + (나가는 호출마다: 비율 × 그 호출에 걸리는 시간)
function serviceTimeOf(element: SimElement, calls: readonly Call[]): number {
  return workTimeOf(element) + sum(calls.map(({ ratio, outcome }) => ratio * outcome.time))
}

// 남는 한도만큼 큐에서 꺼내고 꺼낸 양(초당)을 돌려준다. 꺼내기 연결마다 흐르는 양을 flows 에 적는다
// - 큐가 여럿이면 들어오는 연결 순서대로 꺼낸다
// - 한 큐를 여럿이 꺼내면 연결 방향 순서에서 먼저 오는 요소가 먼저 꺼낸다(나눠 갖지 않는다. 단순한 쪽)
// 처리 한도가 없으면(null) 있는 것을 모두 꺼낸다. 꺼내기 연결의 비율은 쓰지 않는다
function takeFromQueues(
  pulled: readonly Connection[],
  spare: number | null,
  available: Map<string, number>,
  flows: Map<string, number>,
): number {
  let left = spare
  let total = 0
  for (const connection of pulled) {
    const all = (available.get(connection.from) ?? 0) / STEP_SECONDS
    const taken = left === null ? all : Math.min(left, all)
    // 다 꺼냈으면 정확히 0 으로 둔다(빼기에서 생기는 아주 작은 나머지를 남기지 않는다)
    available.set(connection.from, taken === all ? 0 : (all - taken) * STEP_SECONDS)
    flows.set(connection.id, taken)
    total += taken
    if (left !== null) left -= taken
  }
  return total
}

// 큐의 쌓인 것과 대기 시간
function settleQueue({
  before,
  left,
  incoming,
  outgoing,
  returned,
}: {
  readonly before: number // 앞 걸음 끝의 쌓인 것
  readonly left: number // 이번 걸음에 덜어 가고 남은 것
  readonly incoming: number
  readonly outgoing: number
  readonly returned: number
}): QueueResult {
  const stored = left + returned * STEP_SECONDS
  const drained = outgoing - returned
  const waitTime = stored === 0 ? 0 : drained > 0 ? stored / drained : null
  return { stored, incoming, outgoing, returned, growth: (stored - before) / STEP_SECONDS, waitTime }
}

// 큐 요소의 결과: 한도·한 건·실패가 없다
function queueElementState(queue: QueueResult): ElementState {
  return {
    incoming: queue.incoming,
    capacity: null,
    outgoing: queue.outgoing,
    queue: queue.stored,
    rejected: 0,
    timedOut: 0,
    responseTime: 0,
    utilization: null,
    failureRate: 0,
    ...NO_READING,
    serviceTime: 0,
  }
}

// 7. 발생원의 결과: 발생원의 응답 시간(= 나가는 호출에 걸리는 시간)과 실패 비율
function sourcesOf(architecture: Architecture, elements: ReadonlyMap<string, ElementState>): Map<string, SourceResult> {
  const sources = new Map<string, SourceResult>()
  for (const element of architecture.elements) {
    const state = elements.get(element.id)
    if (element.kind !== 'source' || !state) continue
    sources.set(element.id, { responseTime: state.responseTime, errorRate: state.failureRate })
  }
  return sources
}

// 컴퓨트의 개수와 파드의 상태마다의 수. Deployment 가 아닌 컴퓨트(Lambda)는 설정값의 개수 그대로다
function readingOf(element: SimElement, clusters: ClusterStates): Reading {
  if (element.kind !== 'compute') return NO_READING
  return clusters.get(element.region)?.deployments.get(element.id)?.reading ?? { ...NO_READING, count: element.settings.count, starting: 0, notReady: 0 }
}

// 리전(id)마다의 시계
function clocksAt({ regions }: Architecture, steps: number): (regionId: string) => Clock {
  return (regionId) => regionClock(regions.find(({ id }) => id === regionId)?.outage, steps, STEP_SECONDS)
}

// 쌓인 건수(SPEC-008): 앞 걸음 끝에 꺼내 오는 큐마다 쌓인 것 + 이 요소의 대기열
// 도는 중인 파드가 없으면 처리 한도가 0 이라 대기열에도 서지 못하고 버려진다. 그때 들어오는 것이 있으면 적어도 1건으로 본다(깨어날 수 있게)
function backlogOf(element: SimElement, topology: Topology, previous: SimState): number {
  const pulled = topology.incoming(element.id).filter((connection) => topology.modeOf(connection) === 'dequeue')
  const before = previous.elements.get(element.id)
  const stored = sum(pulled.map((connection) => previous.queues.get(connection.from)?.stored ?? 0))
  const backlog = stored + (before?.queue ?? 0)
  const turnedAway = before?.count === 0 && before.incoming > 0
  return turnedAway ? Math.max(backlog, 1) : backlog
}

// 처리 중인 건수(SPEC-008): 앞 걸음에 파드들이 붙들고 있던 요청 = 초당 처리한 양 × 한 건에 걸리는 시간(뒤 요소를 기다리는 시간도)
// 사용률 × 파드 수 × 동시 처리와 같은 값이지만, 처리한 양에서 바로 구해 밀린 것을 비우는 걸음에도 맞고 처리 한도가 없어도 구해진다
function inFlightOf(before: ElementState | undefined): number {
  return before ? before.outgoing * before.serviceTime : 0
}

// 들어오는 호출마다 타임아웃과 지연. Route 53 에서 오는 연결은 그 길로 부르는 사용자마다의 것이다
function callsInto(inbound: readonly Connection[], topology: Topology, ratios: RouteRatios) {
  return inbound
    .filter((connection) => topology.modeOf(connection) === 'call')
    .flatMap((connection) => {
      if (!topology.isDns(connection.from)) return [{ timeout: connection.timeout, latency: topology.latencyOf(connection), used: true }]
      return topology.routes.all.filter(({ back }) => back === connection).map((route) => ({ timeout: route.front.timeout, latency: route.latency, used: (ratios.get(route) ?? 0) > 0 }))
    })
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
