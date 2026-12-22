// 자동 확장 (SPEC-001 "한 걸음" 6, SPEC-006 "한 걸음에서", SPEC-008 "파드 확장"). 노드가 있는 컴퓨트(EKS)의 파드·노드는
// 계산 중의 상태이고, 아키텍처의 설정값(개수)은 고치지 않는다. 노드가 없는 컴퓨트(Lambda)는 상태가 없고 개수가 설정값 그대로다
//
// 파드 수 확인은 세 단계다: 원하는 수 구하기(desiredPods) → 한 번에 늘리기로 자르기 → 줄이기 창으로 자르기(checkPods)
//
// 스펙에 없는 경계는 단순한 쪽으로 정했다
// - 시간은 걸은 수로 센다. 확인 주기·뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다(0.12초 → 3걸음)
//   확인 주기는 적어도 1걸음이다
// - 확인은 걸음의 처음에, 앞 걸음의 값(사용률과 그때 도는 중인 파드 수, 쌓인 건수)만 보고 한다(주기 동안의 평균을 내지 않는다).
//   그래서 줄이는 것은 그 걸음의 처리 한도에 바로 들어가고, 늘린 것은 뜨는 시간이 지난 걸음부터 들어간다
// - 놓기가 노드 늘리기보다 앞이라, 노드가 뜬 걸음에 기다리던 파드가 바로 놓인다
//   노드가 뜨는 시간이 0 이면 노드 늘리기에서 띄운 노드가 그 걸음에 이미 뜬 것이라, 노드를 늘린 뒤 한 번 더 놓는다
// - 개수·노드당 파드 수가 바뀌거나 자동 확장을 켜고 끄면 처음 상태로 다시 맞추고 확인 주기와 줄이기 창을 새로 센다
//   최소·최대(파드·노드)만 바뀌면 지금 것을 그 안으로 맞춘다. 걸음마다 해도 범위 안이면 바뀌는 것이 없어, 바뀌었는지 따로 보지 않는다
//   방식이나 그 밖의 값이 바뀌면 아무것도 맞추지 않고 다음 확인부터 새 값을 쓴다. 줄이기 창의 기록도 이어진다
// - 자동 확장을 끈 EKS 는 설정값이 그대로인 동안 처음 상태 그대로다
import type { AutoscaleSettings, ComputeSettings, NodeSettings, SimElement } from './architecture'
import {
  createPods,
  fitNodes,
  growNodes,
  initialCluster,
  placePods,
  podCountOf,
  readCluster,
  removePods,
  shrinkNodes,
  stepsFor,
  type Clock,
  type ClusterReading,
  type ClusterState,
} from './cluster'

export type AutoscaleState = {
  readonly settings: ClusterSettings // 이 상태를 만든 설정값. 무엇이 바뀌었는지 여기서 안다
  readonly cluster: ClusterState
  readonly lastCheck: number // 마지막으로 확인한(또는 처음 상태로 맞춘) 걸음
  readonly desires: readonly Desire[] // 줄이기 창: 확인마다 구한 원하는 수, 오래된 것부터. 창 밖의 것은 확인할 때 버린다
  readonly reading: ClusterReading // 이 걸음의 결과에 나가는 값
}

// 확인 한 번에 구한 원하는 파드 수(파드 최소·최대 안)
export type Desire = { readonly step: number; readonly pods: number }

type ClusterSettings = ComputeSettings & { readonly nodes: NodeSettings }

export type AutoscaleClock = Clock & {
  readonly utilization: number | null // 앞 걸음의 사용률
  readonly backlog: number // 앞 걸음의 쌓인 건수: 꺼내 오는 큐에 쌓인 것 + 대기열(step.ts 의 backlogOf)
}

// 노드가 있는 컴퓨트의 설정값. 아니면 null
function clusterSettingsOf(element: SimElement): ClusterSettings | null {
  if (element.kind !== 'compute') return null
  const { settings } = element
  return hasNodes(settings) ? settings : null
}

function hasNodes(settings: ComputeSettings): settings is ClusterSettings {
  return settings.nodes !== null
}

// 켜져 있는 자동 확장. 없거나 꺼져 있으면 null
function enabledAutoscaleOf({ autoscale }: ComputeSettings): AutoscaleSettings | null {
  return autoscale?.enabled ? autoscale : null
}

// 처음 상태. 노드가 없는 요소는 undefined
export function initialAutoscale(element: SimElement, clock: Clock): AutoscaleState | undefined {
  const settings = clusterSettingsOf(element)
  return settings ? initialStateOf(settings, clock, undefined) : undefined
}

function initialStateOf(settings: ClusterSettings, clock: Clock, previous: AutoscaleState | undefined): AutoscaleState {
  const autoscale = enabledAutoscaleOf(settings)
  const podCount = autoscale ? clamp(settings.count, autoscale.min, autoscale.max) : settings.count
  const cluster = initialCluster(podCount, settings.nodes, clock.steps)
  // 처음 파드 수를 원하는 수로 적어 두어, 시작하자마자 줄지 않고 줄이기 전 기다림을 다 기다린다(HPA 와 같다)
  const checks = { lastCheck: clock.steps, desires: [{ step: clock.steps, pods: podCount }] }
  return stateOf(settings, cluster, checks, clock, previous)
}

function stateOf(
  settings: ClusterSettings,
  cluster: ClusterState,
  { lastCheck, desires }: Pick<AutoscaleState, 'lastCheck' | 'desires'>,
  clock: Clock,
  previous: AutoscaleState | undefined,
): AutoscaleState {
  const podMax = enabledAutoscaleOf(settings)?.max ?? null
  const reading = readCluster(cluster, settings.nodes, podMax, clock, previous?.reading.cluster ?? null)
  return { settings, cluster, lastCheck, desires, reading }
}

// 걸음의 처음에 파드와 노드를 맞춘다
export function nextAutoscale(
  element: SimElement,
  previous: AutoscaleState | undefined,
  clock: AutoscaleClock,
): AutoscaleState | undefined {
  const settings = clusterSettingsOf(element)
  if (!settings) return undefined
  const autoscale = enabledAutoscaleOf(settings)
  if (!autoscale && previous?.settings === settings) return previous
  if (!autoscale || !previous || needsReset(previous.settings, settings)) return initialStateOf(settings, clock, previous)

  const { nodes } = settings
  const place = (cluster: ClusterState) => placePods(cluster, nodes.podsPerNode, autoscale.startupTime, clock)

  const fitted = fitNodes(fitPods(previous.cluster, autoscale), nodes, clock)
  const checked = isCheckDue(fitted, autoscale, previous.lastCheck, clock)
    ? checkPods(fitted, autoscale, { ...clock, running: previous.reading.count, desires: previous.desires })
    : { cluster: fitted, lastCheck: previous.lastCheck, desires: previous.desires }
  const grown = growNodes(place(checked.cluster), nodes, clock)
  const shrunk = shrinkNodes(place(grown), nodes.min, clock)
  return stateOf(settings, shrunk, checked, clock, previous)
}

function needsReset(before: ClusterSettings, after: ClusterSettings): boolean {
  return (
    before.count !== after.count ||
    before.nodes.podsPerNode !== after.nodes.podsPerNode ||
    enabledAutoscaleOf(before) === null
  )
}

// 파드가 0개이면 확인 주기 대신 0개에서 깨우는 주기로 센다. 0개는 큐에 쌓인 것 기준에서만 된다(사용률 기준은 파드 최소가 1 이상)
function isCheckDue(cluster: ClusterState, { interval, wakeInterval }: AutoscaleSettings, lastCheck: number, { steps, stepSeconds }: Clock): boolean {
  const seconds = podCountOf(cluster) === 0 ? wakeInterval : interval
  return steps - lastCheck >= Math.max(1, stepsFor(seconds, stepSeconds))
}

type CheckInput = AutoscaleClock & {
  readonly running: number // 사용률을 잰 걸음에 도는 중이던 파드 수
  readonly desires: readonly Desire[]
}

type Checked = Pick<AutoscaleState, 'cluster' | 'lastCheck' | 'desires'>

// 파드 수 확인: 원하는 수가 지금 있는 수(세 상태를 모두 센다)보다 크면 한 번에 늘릴 수 있는 만큼까지 만들고,
// 작으면 줄이기 창 안의 가장 큰 원하는 수까지 없앤다
function checkPods(cluster: ClusterState, autoscale: AutoscaleSettings, input: CheckInput): Checked {
  const { steps, stepSeconds } = input
  const count = podCountOf(cluster)
  const desired = clamp(desiredPods(count, autoscale, input), autoscale.min, autoscale.max)
  const wait = stepsFor(autoscale.scaleDownWait, stepSeconds)
  const desires = [...input.desires.filter(({ step }) => steps - step < wait), { step: steps, pods: desired }]
  const checks = { lastCheck: steps, desires }

  if (desired > count) return { cluster: createPods(cluster, Math.min(desired - count, stepLimitOf(count, autoscale))), ...checks }
  const kept = Math.max(...desires.map(({ pods }) => pods))
  return { cluster: kept < count ? removePods(cluster, count - kept) : cluster, ...checks }
}

const TOLERANCE = 0.1 // 사용률이 기준의 ±10% 안이면 그대로 둔다(HPA 의 기본값)
const ROUNDING = 1e-9 // 나누기의 아주 작은 오차로 올림이 하나 더 되거나 ±10% 의 경계를 넘지 않게

// 원하는 파드 수(파드 최소·최대로 자르기 전). 정할 수 없으면 지금 수다:
// 처리 한도가 없어 사용률이 없거나, 도는 중인 파드가 없어 사용률을 잴 곳이 없을 때
function desiredPods(count: number, { method, targetUtilization, perPod }: AutoscaleSettings, { utilization, running, backlog }: CheckInput): number {
  if (method === 'queue') return Math.ceil(backlog / perPod - ROUNDING)
  if (utilization === null || running === 0) return count
  const ratio = utilization / targetUtilization
  return Math.abs(ratio - 1) <= TOLERANCE + ROUNDING ? count : Math.ceil(running * ratio - ROUNDING)
}

const DOUBLE_AT_LEAST = 4 // "두 배까지"에서 파드가 적어도 한 번에 늘릴 수 있는 수(HPA 의 기본값)

// 확인 한 번에 만들 수 있는 파드 수. 0개에서 깨울 때는 방식의 값과 상관없이 하나다
function stepLimitOf(count: number, { step }: AutoscaleSettings): number {
  return step === 'one' || count === 0 ? 1 : Math.max(count, DOUBLE_AT_LEAST)
}

// 파드 수를 파드 최소·최대 안으로. 모자란 파드는 바로 만들고(놓이기를 기다린다) 넘친 파드는 가장 나중에 만든 것부터 없앤다
export function fitPods(cluster: ClusterState, { min, max }: AutoscaleSettings): ClusterState {
  const count = podCountOf(cluster)
  if (count < min) return createPods(cluster, min - count)
  return count > max ? removePods(cluster, count - max) : cluster
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}
