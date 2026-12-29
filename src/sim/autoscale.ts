// 자동 확장 (SPEC-001 "한 걸음" 6, SPEC-006 "한 걸음에서", SPEC-008 "파드 확장"·"노드 확장", SPEC-010 "한 걸음에서", SPEC-024 "배포 중의 자동 확장"). 파드·노드는
// 계산 중의 상태이고, 아키텍처의 설정값(개수)은 고치지 않는다. 클러스터는 리전마다 하나이고(SPEC-018) 서로 모른다: 한 클러스터에 그 리전의 모든 Deployment(EKS)의 파드가 놓인다. Lambda 는 상태가 없고 개수가 설정값 그대로다
//
// 파드 수 확인은 Deployment 마다(요소 목록의 차례) 세 단계다: 원하는 수 구하기(desiredPods) → 한 번에 늘리기로 자르기 → 줄이기 창으로 자르기(checkPods)
//
// 스펙에 없는 경계는 단순한 쪽으로 정했다
// - 시간은 걸은 수로 센다. 확인 주기·부르기까지·뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다(0.12초 → 3걸음)
//   확인 주기와 부르기까지는 적어도 1걸음이다
// - 확인은 걸음의 처음에, 앞 걸음의 값(사용률과 그때 도는 중인 파드 수, 쌓인 건수와 처리 중인 건수)만 보고 한다(주기 동안의 평균을 내지 않는다).
//   그래서 줄이는 것은 그 걸음의 처리 한도에 바로 들어가고(Terminating 은 받지 않는다), 늘린 것은 뜨는 시간과 준비까지가 지난 걸음부터 들어간다
// - 놓기가 노드 늘리기보다 앞이라, 노드가 뜬 걸음에 기다리던 파드가 바로 놓인다
//   노드가 뜨는 시간이 0 이면 노드 늘리기에서 띄운 노드가 그 걸음에 이미 뜬 것이라, 노드를 늘린 뒤 한 번 더 놓는다
// - 노드는 부르기까지의 간격마다 부른다. 간격은 자리 없는 파드가 생긴 때가 아니라 처음 상태에서부터 확인 주기처럼 이어 센다
//   간격이 된 걸음에는 그 걸음의 파드 수 확인에서 만든 파드까지 보고 부른다
// - 인스턴스 종류가 바뀌면 클러스터 전체를 처음 상태로 다시 맞추고 확인 주기·부르기까지·줄이기 창을 새로 센다
//   개수나 요청량이 바뀌거나 자동 확장을 켜고 끄거나 새로 들어온 Deployment 는 그것만 처음 상태로 맞추고 그것의 확인 주기·줄이기 창만 새로 센다. 부르기까지는 클러스터의 것이라 이어 센다
//   그런 것이 여럿이면 앞 파드를 모두 비운 뒤 요소 목록의 차례대로 들인다. 맞춘 걸음에는 파드 수를 확인하지 않는다
//   최소·최대(파드·노드)만 바뀌면 지금 것을 그 안으로 맞춘다. 걸음마다 해도 범위 안이면 바뀌는 것이 없어, 바뀌었는지 따로 보지 않는다
//   방식이나 그 밖의 값이 바뀌면 아무것도 맞추지 않고 다음 확인부터 새 값을 쓴다. 줄이기 창의 기록도 이어진다
// - 자동 확장을 끈 Deployment 는 파드 수를 확인하지 않을 뿐이다. 노드 확장은 클러스터의 것이라 모두 꺼도 돈다
//   모두 끄고 설정값이 그대로인 동안에는 부를 노드도 지울 노드도 없어 처음 상태 그대로다
import type { Architecture, AutoscaleSettings, ClusterSettings, ComputeElement, ComputeSettings, NodeSettings, Region } from './architecture'
import {
  admitPods,
  clearGonePods,
  createPods,
  fitNodes,
  growNodes,
  initialCluster,
  keepDeployments,
  noteArrivals,
  noteNotPlaced,
  placePods,
  readCluster,
  readPods,
  removePods,
  shrinkNodes,
  stepsFor,
  type Clock,
  type ClusterResult,
  type ClusterState,
  type PodReading,
  type PodStart,
  type RequestsOf,
} from './cluster'
import { NOTHING, type Happening, type Note } from './happenings'
import { cutShort, isStartDue, NO_ROLLOUT, readRollout, replicasOf, stepRollout, type Rolled, type RolloutReading, type RolloutState } from './rollout'
import { deploymentsIn } from './products'

// 클러스터 하나의 계산 중 상태
export type AutoscaleState = {
  readonly nodes: NodeSettings // 이 상태를 만든 노드 설정. 인스턴스 종류가 바뀌었는지 여기서 안다
  readonly cluster: ClusterState
  readonly lastCall: number // 마지막으로 노드를 부를지 본(또는 처음 상태로 맞춘) 걸음
  readonly triedNodes: number // 자리 없는 파드를 마지막으로 놓아 보았을 때 뜬 노드의 수. 달라지면 못 놓은 것을 다시 알린다(SPEC-023)
  readonly happenings: readonly Happening[] // 이 걸음에 일어난 일, 일어난 차례
  readonly deployments: ReadonlyMap<string, DeploymentState> // 요소 id 마다, 요소 목록의 차례
  readonly result: ClusterResult // 이 걸음의 결과에 나가는 클러스터의 모습
}

// 리전(id)마다의 클러스터. Deployment 가 없는 리전은 들어 있지 않다
export type ClusterStates = ReadonlyMap<string, AutoscaleState>

// Deployment 하나의 파드 수 확인
export type DeploymentState = {
  readonly settings: ComputeSettings // 이 상태를 만든 설정값. 무엇이 바뀌었는지 여기서 안다
  readonly lastCheck: number // 마지막으로 확인한(또는 처음 상태로 맞춘) 걸음
  readonly desires: readonly Desire[] // 줄이기 창: 확인마다 구한 원하는 수, 오래된 것부터. 창 밖의 것은 확인할 때 버린다
  readonly rollout: RolloutState
  readonly reading: DeploymentReading // 이 걸음의 요소 결과에 나가는 값
}

// 확인 한 번에 구한 원하는 파드 수(파드 최소·최대 안)
export type Desire = { readonly step: number; readonly pods: number }

type Checks = Omit<DeploymentState, 'reading'>

// 파드 수 확인을 마친 Deployment 하나. 배포의 셈은 아직이다
type Scaled = Pick<Checks, 'lastCheck' | 'desires'> & { readonly rolled: Rolled }

export type DeploymentReading = PodReading & { readonly rollout: RolloutReading | null }

// 파드 수를 확인할 때 보는 앞 걸음의 값
export type DeploymentLoad = {
  readonly utilization: number | null // 앞 걸음의 사용률
  readonly backlog: number // 앞 걸음의 쌓인 건수: 꺼내 오는 큐에 쌓인 것 + 대기열(step.ts 의 backlogOf)
  readonly inFlight: number // 앞 걸음의 처리 중인 건수(step.ts 의 inFlightOf)
  readonly rolloutRequested: boolean // "지금 배포"를 눌렀는가(SPEC-024)
}

// 켜져 있는 자동 확장. 없거나 꺼져 있으면 null
function enabledAutoscaleOf({ autoscale }: ComputeSettings): AutoscaleSettings | null {
  return autoscale?.enabled ? autoscale : null
}

// 모든 리전의 클러스터의 처음 상태
export function initialClusters(architecture: Architecture, clockOf: ClockOf): ClusterStates {
  return clustersOf(architecture, ({ id, cluster }, deployments) => initialAutoscale(cluster, deployments, clockOf(id), null, NO_ROLLOUTS))
}

// 모든 리전의 클러스터를 한 걸음 맞춘다. 다른 리전으로 옮긴 Deployment 는 앞 리전에서는 나간 것, 새 리전에서는 새로 들어온 것이다
// 장애 중인 리전(outages, SPEC-020)은 건너뛴다: 앞의 것 그대로이고, 그동안 고친 설정은 장애가 끝난 걸음부터 쓴다
export function nextClusters(architecture: Architecture, previous: ClusterStates, clockOf: ClockOf, loadOf: LoadOf, outages: ReadonlySet<string>): ClusterStates {
  return clustersOf(architecture, ({ id, cluster }, deployments) => {
    const before = previous.get(id) ?? null
    return before !== null && outages.has(id) ? withoutHappenings(before) : nextAutoscale(cluster, deployments, before, clockOf(id), loadOf)
  })
}

// 멈춘 걸음에는 일어난 일이 없다
function withoutHappenings(state: AutoscaleState): AutoscaleState {
  return state.happenings === NOTHING ? state : { ...state, happenings: NOTHING }
}

// 리전(id)마다의 시계. 장애로 멈췄던 리전은 그만큼 늦다(outage.ts 의 regionClock)
type ClockOf = (regionId: string) => Clock

function clustersOf(architecture: Architecture, stateOf: (region: Region, deployments: readonly ComputeElement[]) => AutoscaleState): ClusterStates {
  return new Map(
    architecture.regions.flatMap((region) => {
      const deployments = deploymentsIn(architecture, region.id)
      return deployments.length === 0 ? [] : [[region.id, stateOf(region, deployments)] as const]
    }),
  )
}

type LoadOf = (element: ComputeElement) => DeploymentLoad

const NO_ROLLOUTS = () => NO_ROLLOUT

// 클러스터 하나의 처음 상태(SPEC-010 "처음 상태"). rolloutOf: Deployment 마다 이어 받을 배포
function initialAutoscale({ nodes }: ClusterSettings, deployments: readonly ComputeElement[], clock: Clock, previous: AutoscaleState | null, rolloutOf: (element: ComputeElement) => RolloutState): AutoscaleState {
  const checks = deployments.map((element) => [element.id, initialChecksOf(element.settings, clock, rolloutOf(element))] as const)
  const demands = checks.map(([deployment, { settings, rollout: { version } }]) => ({ deployment, count: initialPodsOf(settings), version }))
  const cluster = initialCluster(demands, nodes, requestsFrom(new Map(checks)), clock.steps, previous?.cluster.nextSerial)
  return stateOf({ nodes, cluster, lastCall: clock.steps, triedNodes: upNodesOf(cluster, clock), happenings: NOTHING }, new Map(checks), clock, previous)
}

// 처음 파드 수를 원하는 수로 적어 두어, 시작하자마자 줄지 않고 줄이기 전 기다림을 다 기다린다(HPA 와 같다)
function initialChecksOf(settings: ComputeSettings, { steps }: Clock, rollout: RolloutState): Checks {
  return { settings, rollout, lastCheck: steps, desires: [{ step: steps, pods: initialPodsOf(settings) }] }
}

function initialPodsOf(settings: ComputeSettings): number {
  const autoscale = enabledAutoscaleOf(settings)
  return autoscale ? clamp(settings.count, autoscale.min, autoscale.max) : settings.count
}

// 요소 id 로 요청량을 찾는다. 클러스터의 파드는 모두 들어 있는 Deployment 의 것이다
function requestsFrom(deployments: ReadonlyMap<string, { readonly settings: ComputeSettings }>): RequestsOf {
  return (id) => {
    const found = deployments.get(id)
    if (found === undefined) throw new Error(`클러스터에 없는 Deployment 의 파드다: ${id}`)
    return found.settings.requests
  }
}

function stateOf(
  shared: Omit<AutoscaleState, 'deployments' | 'result'>,
  checks: ReadonlyMap<string, Checks>,
  clock: Clock,
  previous: AutoscaleState | null,
): AutoscaleState {
  const requestsOf = requestsFrom(checks)
  const result = readCluster(shared.cluster, shared.nodes, requestsOf, clock, previous?.result ?? null)
  const deployments = new Map(
    [...checks].map(([id, check]) => {
      const podMax = enabledAutoscaleOf(check.settings)?.max ?? null
      return [id, { ...check, reading: { ...readPods(result, id, requestsOf, podMax, shared.nodes.max), rollout: readRollout(shared.cluster, id, check.rollout, clock) } }] as const
    }),
  )
  return { ...shared, deployments, result }
}

// 걸음의 처음에 클러스터의 파드와 노드를 맞춘다(SPEC-010 · SPEC-022 "한 걸음에서"): 파드 수 확인 → 배포(SPEC-024) → 끝난 파드 치우기 → 놓기 → 노드 늘리기 → 노드 줄이기
function nextAutoscale(
  settings: ClusterSettings,
  deployments: readonly ComputeElement[],
  previous: AutoscaleState | null,
  clock: Clock,
  loadOf: LoadOf,
): AutoscaleState {
  const { nodes } = settings
  // 이 걸음에 시작할 배포까지 넣은, 이어 가는 배포. 진행 중에 누른 "지금 배포"는 받지 않는다
  const rolloutOf = ({ id, settings: { rollout: values } }: ComputeElement, isRequested: boolean): RolloutState => {
    const rollout = previous?.deployments.get(id)?.rollout ?? NO_ROLLOUT
    const starts = (values !== null && isStartDue(values, clock)) || (isRequested && rollout.active === null)
    return starts ? { ...rollout, queued: true } : rollout
  }
  if (previous === null || previous.nodes.instanceType !== nodes.instanceType) {
    return initialAutoscale(settings, deployments, clock, previous, (element) => cutShort(rolloutOf(element, loadOf(element).rolloutRequested), clock))
  }

  // 앞 상태를 이어 가는 Deployment. 나머지(나간 것, 처음 상태로 맞출 것)의 파드는 먼저 모두 비운다
  const continued = new Map(
    deployments.flatMap(({ id, settings }) => {
      const before = previous.deployments.get(id)
      return before !== undefined && !needsReset(before.settings, settings) ? [[id, before] as const] : []
    }),
  )
  // 끝난 파드도 여기서 치운다. 파드 수 확인은 Terminating 을 세지 않아 앞에서 치워도 같고, 처음 상태로 들이는 파드가 그 자리를 쓸 수 있다
  let cluster = clearGonePods(keepDeployments(previous.cluster, (id) => continued.has(id)), clock.steps)
  const happenings: Happening[] = []
  const note: Note = (happening) => happenings.push(happening)
  if (hasStarting(previous)) noteArrivals(cluster, clock.steps, note)
  const madeBefore = cluster.nextSerial
  const requestsOf = requestsFrom(new Map(deployments.map((element) => [element.id, element])))
  // 새로 들어왔거나 처음 상태로 맞출 Deployment. 진행 중이던 배포는 끝난 것이 된다
  const entered = (state: ClusterState, { id, settings }: ComputeElement, before: RolloutState): Scaled => {
    const { rollout, lastCheck, desires } = initialChecksOf(settings, clock, cutShort(before, clock))
    const demand = { deployment: id, count: initialPodsOf(settings), version: rollout.version }
    return { rolled: { cluster: admitPods(state, demand, nodes, requestsOf, clock.steps), rollout }, lastCheck, desires }
  }
  // 이어 가는 Deployment 의 파드 수 확인
  const scaled = (state: Rolled, { id, settings }: ComputeElement, { lastCheck, desires, reading }: DeploymentState, load: DeploymentLoad): Scaled => {
    const autoscale = enabledAutoscaleOf(settings)
    if (autoscale === null) return { rolled: state, lastCheck, desires }
    const fitted = fitPods(state, id, autoscale, clock, note)
    if (!isCheckDue(replicasOf(fitted.cluster, id, fitted.rollout), autoscale, lastCheck, clock)) return { rolled: fitted, lastCheck, desires }
    const checked = checkPods(fitted, id, autoscale, { ...clock, ...load, running: reading.count, desires }, note)
    return { rolled: checked, lastCheck: clock.steps, desires: checked.desires }
  }
  const checks = new Map<string, Checks>()
  for (const element of deployments) {
    const { id, settings } = element
    const before = continued.get(id)
    const load = loadOf(element)
    const rollout = rolloutOf(element, load.rolloutRequested)
    const { rolled, ...check } = before === undefined ? entered(cluster, element, rollout) : scaled({ cluster, rollout }, element, before, load)
    const moved = settings.rollout === null ? rolled : stepRollout(rolled.cluster, id, rolled.rollout, settings.rollout, settings.autoscale?.terminationTime ?? 0, clock, note)
    cluster = moved.cluster
    checks.set(id, { ...check, settings, rollout: moved.rollout })
  }

  const startOf = (id: string): PodStart => checks.get(id)?.settings.autoscale ?? NO_WAIT
  const place = (state: ClusterState) => placePods(state, nodes, requestsOf, startOf, clock, note)
  const placed = place(fitNodes(cluster, nodes, clock, note))
  const triedNodes = upNodesOf(placed, clock)
  // 새로 생긴 자리 없는 파드만, 뜬 노드의 수가 달라졌으면 모두. 처음 상태로 맞춘 Deployment 의 것은 이 걸음에는 알리지 않는다
  const noteContinued: Note = (happening) => {
    if ('deployment' in happening && continued.has(happening.deployment)) note(happening)
  }
  noteNotPlaced(placed, nodes, requestsOf, clock.steps, triedNodes === previous.triedNodes ? madeBefore : 0, noteContinued)
  const callDue = isDue(previous.lastCall, nodes.callInterval, clock)
  const grown = callDue ? growNodes(placed, nodes, requestsOf, clock, note) : placed
  const shrunk = shrinkNodes(place(grown), nodes, clock, note)
  const lastCall = callDue ? clock.steps : previous.lastCall
  return stateOf({ nodes, cluster: shrunk, lastCall, triedNodes, happenings: happenings.length === 0 ? NOTHING : happenings }, checks, clock, previous)
}

// 앞 걸음에 뜨는 중이던 노드나 파드가 있는가. 없으면 이 걸음에 뜰 것도 없어 파드를 훑지 않는다
function hasStarting({ result, deployments }: AutoscaleState): boolean {
  if (result.nodes.some(({ up }) => !up)) return true
  for (const { reading } of deployments.values()) if (reading.starting > 0) return true
  return false
}

function upNodesOf({ nodes }: ClusterState, { steps }: Clock): number {
  return nodes.reduce((total, { readyAt }) => (readyAt <= steps ? total + 1 : total), 0)
}

// 자동 확장의 값이 없는 Deployment 의 파드는 놓이면 바로 받는다
const NO_WAIT: PodStart = { startupTime: 0, readyTime: 0 }

// 문서에 없는 요소(ids 밖)의 파드와 확인 기록을 뺀 상태. 걸음 없이 지웠다 되돌릴 때 step.ts 의 withoutRemoved 가 쓴다
export function withoutDeployments(clusters: ClusterStates, ids: ReadonlySet<string>, clockOf: ClockOf): ClusterStates {
  return new Map([...clusters].filter(([, { deployments }]) => [...deployments.keys()].some((id) => ids.has(id))).map(([region, state]) => [region, keepIn(state, ids, clockOf(region))] as const))
}

function keepIn(state: AutoscaleState, ids: ReadonlySet<string>, clock: Clock): AutoscaleState {
  if ([...state.deployments.keys()].every((id) => ids.has(id))) return state
  const checks = new Map([...state.deployments].filter(([id]) => ids.has(id)))
  return stateOf({ ...state, cluster: keepDeployments(state.cluster, (id) => ids.has(id)) }, checks, clock, state)
}

// 그 Deployment 를 처음 상태로 다시 맞춰야 하는가(SPEC-010 "도는 중에 설정을 바꾸면")
function needsReset(before: ComputeSettings, after: ComputeSettings): boolean {
  return (
    before.count !== after.count ||
    before.requests.cpu !== after.requests.cpu ||
    before.requests.memory !== after.requests.memory ||
    (enabledAutoscaleOf(before) === null) !== (enabledAutoscaleOf(after) === null)
  )
}

// 파드가 0개이면 확인 주기 대신 0개에서 깨우는 주기로 센다. 0개는 큐에 쌓인 것 기준에서만 된다(사용률 기준은 파드 최소가 1 이상)
function isCheckDue(podCount: number, { interval, wakeInterval }: AutoscaleSettings, lastCheck: number, clock: Clock): boolean {
  return isDue(lastCheck, podCount === 0 ? wakeInterval : interval, clock)
}

// 마지막으로 한 걸음에서 간격만큼 지났는가. 간격은 적어도 1걸음이다
function isDue(last: number, seconds: number, { steps, stepSeconds }: Clock): boolean {
  return steps - last >= Math.max(1, stepsFor(seconds, stepSeconds))
}

type CheckInput = Clock & DeploymentLoad & {
  readonly running: number // 사용률을 잰 걸음에 준비되어 받던(Running 1/1) 파드 수
  readonly desires: readonly Desire[]
}

// 파드 수 확인: 원하는 수가 지금 있는 수(replicas)보다 크면 한 번에 늘릴 수 있는 만큼까지 만들고,
// 작으면 줄이기 창 안의 가장 큰 원하는 수까지 없앤다
function checkPods(
  rolled: Rolled,
  id: string,
  autoscale: AutoscaleSettings,
  input: CheckInput,
  note: Note,
): Rolled & { readonly desires: readonly Desire[] } {
  const { steps, stepSeconds } = input
  const count = replicasOf(rolled.cluster, id, rolled.rollout)
  const desired = clamp(desiredPods(count, autoscale, input), autoscale.min, autoscale.max)
  const wait = stepsFor(autoscale.scaleDownWait, stepSeconds)
  const desires = [...input.desires.filter(({ step }) => steps - step < wait), { step: steps, pods: desired }]

  const kept = Math.max(...desires.map(({ pods }) => pods))
  const next = desired > count ? count + Math.min(desired - count, stepLimitOf(count, autoscale)) : Math.min(count, kept)
  if (next !== count) note({ type: 'rescaled', deployment: id, method: autoscale.method, from: count, to: next })
  return { ...setReplicas(rolled, id, next, autoscale.terminationTime, input, note), desires }
}

// replicas 를 바꾼다: 모자라면 만들고(놓이기를 기다린다) 넘치면 가장 나중에 만든 것부터 없앤다
// 배포 중에는 있어야 할 수만 바꾼다. 어느 버전을 만들고 없앨지는 배포의 셈(stepRollout)이 정한다
function setReplicas({ cluster, rollout }: Rolled, id: string, next: number, terminationTime: number, clock: Clock, note: Note): Rolled {
  const { version, active } = rollout
  const count = replicasOf(cluster, id, rollout)
  if (next === count) return { cluster, rollout }
  if (active !== null) return { cluster, rollout: { ...rollout, active: { ...active, replicas: next } } }
  note({ type: 'replicasChanged', deployment: id, version, from: count, to: next })
  return { cluster: next > count ? createPods(cluster, id, next - count, version) : removePods(cluster, id, count - next, terminationTime, clock, note), rollout }
}

const TOLERANCE = 0.1 // 사용률이 기준의 ±10% 안이면 그대로 둔다(HPA 의 기본값)
const ROUNDING = 1e-9 // 나누기의 아주 작은 오차로 올림이 하나 더 되거나 ±10% 의 경계를 넘지 않게

// 원하는 파드 수(파드 최소·최대로 자르기 전). 정할 수 없으면 지금 수다:
// 처리 한도가 없어 사용률이 없거나, 도는 중인 파드가 없어 사용률을 잴 곳이 없을 때
function desiredPods(count: number, { method, targetUtilization, perPod }: AutoscaleSettings, { utilization, running, backlog, inFlight }: CheckInput): number {
  if (method === 'queue') return Math.ceil((backlog + inFlight) / perPod - ROUNDING)
  if (utilization === null || running === 0) return count
  const ratio = utilization / targetUtilization
  return Math.abs(ratio - 1) <= TOLERANCE + ROUNDING ? count : Math.ceil(running * ratio - ROUNDING)
}

const DOUBLE_AT_LEAST = 4 // "두 배까지"에서 파드가 적어도 한 번에 늘릴 수 있는 수(HPA 의 기본값)

// 확인 한 번에 만들 수 있는 파드 수. 0개에서 깨울 때는 방식의 값과 상관없이 하나다
function stepLimitOf(count: number, { step }: AutoscaleSettings): number {
  return step === 'one' || count === 0 ? 1 : Math.max(count, DOUBLE_AT_LEAST)
}

// 파드 수를 파드 최소·최대 안으로. 확인한 것이 아니라 설정을 바꾼 것이라 rescaled 는 알리지 않는다
function fitPods(rolled: Rolled, id: string, { min, max, terminationTime }: AutoscaleSettings, clock: Clock, note: Note): Rolled {
  return setReplicas(rolled, id, clamp(replicasOf(rolled.cluster, id, rolled.rollout), min, max), terminationTime, clock, note)
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
