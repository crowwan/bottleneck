// 자동 확장 (SPEC-001 "한 걸음" 6, SPEC-006 "한 걸음에서"). 노드가 있는 컴퓨트(EKS)의 파드·노드는 계산 중의 상태이고,
// 아키텍처의 설정값(개수)은 고치지 않는다. 노드가 없는 컴퓨트(Lambda)는 상태가 없고 개수가 설정값 그대로다
//
// 스펙에 없는 경계는 단순한 쪽으로 정했다
// - 시간은 걸은 수로 센다. 확인 주기·뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다(0.12초 → 3걸음)
//   확인 주기는 적어도 1걸음이다
// - 확인은 걸음의 처음에, 앞 걸음의 사용률 하나만 보고 한다(주기 동안의 평균을 내지 않는다).
//   그래서 줄이는 것은 그 걸음의 처리 한도에 바로 들어가고, 늘린 것은 뜨는 시간이 지난 걸음부터 들어간다
// - 뜨는 중·자리 없는 것이 있어도 사용률이 기준을 넘으면 확인 주기마다 하나씩 더 만든다. 최대·최소에는 세 상태를 모두 센다
// - 놓기가 노드 늘리기보다 앞이라, 노드가 뜬 걸음에 기다리던 파드가 바로 놓인다
//   노드가 뜨는 시간이 0 이면 노드 늘리기에서 띄운 노드가 그 걸음에 이미 뜬 것이라, 노드를 늘린 뒤 한 번 더 놓는다
// - 개수·노드당 파드 수가 바뀌거나 자동 확장을 켜고 끄면 처음 상태로 다시 맞추고 확인 주기를 새로 센다
//   최소·최대(파드·노드)만 바뀌면 지금 것을 그 안으로 맞춘다. 걸음마다 해도 범위 안이면 바뀌는 것이 없어, 바뀌었는지 따로 보지 않는다
// - 사용률이 없으면(처리 한도 없음) 늘리지도 줄이지도 않는다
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
  readonly reading: ClusterReading // 이 걸음의 결과에 나가는 값
}

type ClusterSettings = ComputeSettings & { readonly nodes: NodeSettings }

export type AutoscaleClock = Clock & {
  readonly utilization: number | null // 앞 걸음의 사용률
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
  return stateOf(settings, initialCluster(podCount, settings.nodes, clock.steps), clock.steps, clock, previous)
}

function stateOf(
  settings: ClusterSettings,
  cluster: ClusterState,
  lastCheck: number,
  clock: Clock,
  previous: AutoscaleState | undefined,
): AutoscaleState {
  const podMax = enabledAutoscaleOf(settings)?.max ?? null
  const reading = readCluster(cluster, settings.nodes, podMax, clock, previous?.reading.cluster ?? null)
  return { settings, cluster, lastCheck, reading }
}

// 걸음의 처음에 파드와 노드를 맞춘다
export function nextAutoscale(
  element: SimElement,
  previous: AutoscaleState | undefined,
  clock: AutoscaleClock,
): AutoscaleState | undefined {
  const settings = clusterSettingsOf(element)
  if (!settings) return undefined
  const { steps, stepSeconds, utilization } = clock
  const autoscale = enabledAutoscaleOf(settings)
  if (!autoscale && previous?.settings === settings) return previous
  if (!autoscale || !previous || needsReset(previous.settings, settings)) return initialStateOf(settings, clock, previous)

  const { nodes } = settings
  const place = (cluster: ClusterState) => placePods(cluster, nodes.podsPerNode, autoscale.startupTime, clock)

  const fitted = fitNodes(fitPods(previous.cluster, autoscale), nodes, clock)
  const due = steps - previous.lastCheck >= Math.max(1, stepsFor(autoscale.interval, stepSeconds))
  const checked = due ? checkPods(fitted, autoscale, utilization) : fitted
  const grown = growNodes(place(checked), nodes, clock)
  const shrunk = shrinkNodes(place(grown), nodes.min, clock)
  return stateOf(settings, shrunk, due ? steps : previous.lastCheck, clock, previous)
}

function needsReset(before: ClusterSettings, after: ClusterSettings): boolean {
  return (
    before.count !== after.count ||
    before.nodes.podsPerNode !== after.nodes.podsPerNode ||
    enabledAutoscaleOf(before) === null
  )
}

// 파드 수 확인: 기준을 넘으면 하나 만들고(파드 최대까지), 기준의 절반 아래면 하나 없앤다(파드 최소까지)
export function checkPods(cluster: ClusterState, { min, max, targetUtilization }: AutoscaleSettings, utilization: number | null): ClusterState {
  if (utilization === null) return cluster
  const count = podCountOf(cluster)
  if (utilization > targetUtilization && count < max) return createPods(cluster, 1)
  if (utilization < targetUtilization / 2 && count > min) return removePods(cluster, 1)
  return cluster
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
