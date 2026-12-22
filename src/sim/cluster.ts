// 클러스터: 노드와 거기 놓인 모든 Deployment 의 파드 (SPEC-006 "말", SPEC-010 "처음 상태"·"한 걸음에서"). 문서에 하나다
// 상태(ClusterState)와 그것을 바꾸는 순수 함수들, 화면이 읽을 모습(ClusterResult·PodReading)이 여기 있다. 언제 부르는지(차례)는 autoscale.ts 가 정한다
// 바뀐 것이 없으면 받은 객체를 그대로 돌려준다
//
// 파드·노드가 도는 중인지·뜬 것인지는 따로 적지 않고 그렇게 되는 걸음(readyAt)과 지금 걸음을 견줘 정한다
import type { NodeSettings } from './architecture'

// 노드에 놓인 파드
export type PlacedPod = {
  readonly deployment: string // 어느 Deployment 의 것인가(요소 id)
  readonly node: number // 놓인 노드의 번호
  readonly placedAt: number // 놓인 걸음
  readonly readyAt: number // 도는 중이 되는 걸음
}

// 자리 없는(Pending) 파드 여럿: 한 Deployment 가 이어서 만든 것. 개수에는 위 끝이 없어(100만도 된다) 하나씩 두지 않고 수로 둔다
export type PendingPods = {
  readonly deployment: string
  readonly count: number // 1 이상
}

export type ClusterNode = {
  readonly number: number // 뜬 차례. 다시 쓰지 않는다
  readonly readyAt: number // 뜬 것이 되는 걸음. 처음 상태로 맞추며 둔 노드는 0(늘 떠 있던 것), 띄운 노드는 늘 1 이상이다
  readonly emptySince: number | null // 뜬 채 비기 시작한 걸음. 뜨는 중이거나 파드가 있으면 null
}

export type ClusterState = {
  // 모든 Deployment 의 파드, 만든 차례. 놓인 것은 하나씩이라 노드 최대 × 노드당 파드 수를 넘지 않는다
  readonly pods: readonly (PlacedPod | PendingPods)[]
  readonly nodes: readonly ClusterNode[] // 번호 차례
  readonly nextNumber: number // 다음에 뜰 노드의 번호
}

export type PodPhase = 'running' | 'starting'

// 화면이 읽을 클러스터의 모습(SimResult.cluster)
export type ClusterResult = {
  readonly podsPerNode: number // 노드당 파드 수. 빈자리 = 이것 − 놓인 파드 수
  readonly nodes: readonly {
    readonly number: number
    readonly up: boolean // 뜬 것인가. 아니면 뜨는 중
    readonly upAt: number // 뜬 것이 되는 시각(초). 처음 상태로 맞추며 둔 노드는 0
    readonly pods: readonly PodResult[] // 놓인 파드, 놓인 차례
  }[]
  readonly pending: readonly PendingPods[] // 자리 없는 파드, 만든 차례. 이웃한 둘은 서로 다른 Deployment 다
}

export type PodResult = {
  readonly deployment: string // 요소 id
  readonly phase: PodPhase
}

// Deployment 하나의 파드 수와 늘어날 것이 남아 있는가. 요소의 결과(ElementResult)에 그대로 나간다
export type PodReading = {
  readonly count: number // 도는 중
  readonly starting: number // 뜨는 중
  readonly unplaced: number // 자리 없음
  readonly canGrow: boolean // 늘어날 것이 남아 있는가(SPEC-006 "늘리는 동안의 표시")
}

export type Clock = {
  readonly steps: number // 이번 걸음을 마친 뒤의 걸은 수
  readonly stepSeconds: number
}

// 처음 상태: 파드가 다 들어갈 만큼의 노드가 이미 떠 있고, 번호가 낮은 노드부터 채운 파드가 모두 도는 중이다
// 채우는 차례는 받은 차례(요소 목록의 차례)다. 노드 최대까지 채우고 남은 파드는 자리 없음이라, 뒤 Deployment 의 파드부터 자리가 없다
export function initialCluster(demands: readonly PendingPods[], settings: NodeSettings, steps: number): ClusterState {
  const base = addNodes({ pods: [], nodes: [], nextNumber: 1 }, Math.min(settings.min, settings.max), 0)
  const filled = demands.reduce((cluster, { deployment, count }) => admitPods(cluster, deployment, count, settings, steps), base)
  const used = usedSeatsOf(filled)
  return { ...filled, nodes: filled.nodes.map((node) => (used.has(node.number) ? node : { ...node, emptySince: steps })) }
}

// Deployment 하나의 파드를 처음 상태로 들인다(SPEC-010 "도는 중에 설정을 바꾸면"): 모두 도는 중으로, 뜬 노드 가운데 번호가 낮은 노드의 빈자리부터.
// 모자라면 이미 뜬 노드를 더 둔다. 노드 최대(뜨는 중인 노드도 센다)를 넘는 것은 만든 차례의 끝에서 자리 없음으로 기다린다
// 그 Deployment 의 앞 파드는 이미 없어야 한다. 다른 Deployment 의 것은 자리 없는 것까지 그대로다
export function admitPods(cluster: ClusterState, deployment: string, count: number, { podsPerNode, max }: NodeSettings, steps: number): ClusterState {
  if (count === 0) return cluster
  const short = Math.ceil((count - freeSeatsOf(cluster, podsPerNode, steps).length) / podsPerNode)
  const roomy = addNodes(cluster, Math.min(short, max - cluster.nodes.length), 0)
  // 먼저 기다리던 다른 Deployment 의 파드가 자리를 가져가지 않게 그것을 빼고 놓는다
  const alone: ClusterState = { ...roomy, pods: [...roomy.pods.filter(isPlaced), { deployment, count }] }
  const admitted = placePods(alone, podsPerNode, () => 0, { steps, stepSeconds: 1 }).pods.filter((pod) => pod.deployment === deployment)
  return { ...roomy, pods: [...roomy.pods, ...admitted] }
}

// Deployment 하나의 파드 수. 세 상태를 모두 센다
export function podCountOf({ pods }: ClusterState, deployment: string): number {
  return pods.reduce((total, pod) => (pod.deployment === deployment ? total + sizeOf(pod) : total), 0)
}

function isPlaced(pod: PlacedPod | PendingPods): pod is PlacedPod {
  return 'node' in pod
}

function sizeOf(pod: PlacedPod | PendingPods): number {
  return isPlaced(pod) ? 1 : pod.count
}

// 자리 없는 파드 수. 어느 Deployment 의 것이든 모두 센다
function unplacedOf({ pods }: ClusterState): number {
  return pods.reduce((total, pod) => (isPlaced(pod) ? total : total + pod.count), 0)
}

// 파드를 만든다. 놓기 전이라 자리 없음이다
export function createPods(cluster: ClusterState, deployment: string, count: number): ClusterState {
  return { ...cluster, pods: withPending(cluster.pods, { deployment, count }) }
}

// 만든 차례의 끝에 자리 없는 파드를 더한다. 바로 앞이 같은 Deployment 의 자리 없는 파드면 수로 합친다
function withPending<T extends PlacedPod | PendingPods>(pods: readonly T[], added: PendingPods): (T | PendingPods)[] {
  const last = pods.at(-1)
  if (last === undefined || isPlaced(last) || last.deployment !== added.deployment) return [...pods, added]
  return [...pods.slice(0, -1), { ...added, count: last.count + added.count }]
}

// 그 Deployment 의 파드를 없앤다: 가장 나중에 만든 것부터. 다른 Deployment 의 것은 그대로다
export function removePods(cluster: ClusterState, deployment: string, count: number): ClusterState {
  let left = count
  const kept: (PlacedPod | PendingPods)[] = []
  for (const pod of [...cluster.pods].reverse()) {
    if (pod.deployment !== deployment || left === 0) {
      kept.push(pod)
      continue
    }
    const size = sizeOf(pod)
    const removed = Math.min(size, left)
    left -= removed
    if (removed < size) kept.push({ deployment, count: size - removed })
  }
  return { ...cluster, pods: kept.reverse() }
}

// 문서에서 나간 Deployment 의 파드를 모두 없앤다. 있던 자리는 빈자리가 된다
export function keepDeployments(cluster: ClusterState, stays: (deployment: string) => boolean): ClusterState {
  return cluster.pods.every(({ deployment }) => stays(deployment)) ? cluster : { ...cluster, pods: cluster.pods.filter(({ deployment }) => stays(deployment)) }
}

// 놓기: 자리 없는 파드를 어느 Deployment 의 것이든 만든 차례대로, 뜬 노드 가운데 번호가 가장 낮은 노드의 빈자리에
// 파드가 뜨는 시간은 Deployment 마다 다르다
export function placePods(cluster: ClusterState, podsPerNode: number, startupTimeOf: (deployment: string) => number, { steps, stepSeconds }: Clock): ClusterState {
  const unplaced = unplacedOf(cluster)
  if (unplaced === 0) return cluster

  const seats = freeSeatsOf(cluster, podsPerNode, steps).slice(0, unplaced)
  if (seats.length === 0) return cluster

  let taken = 0
  const pods = cluster.pods.flatMap((pod): (PlacedPod | PendingPods)[] => {
    if (isPlaced(pod) || taken === seats.length) return [pod]
    const { deployment, count } = pod
    const readyAt = steps + stepsFor(startupTimeOf(deployment), stepSeconds)
    const placed = seats.slice(taken, taken + count).map((node) => ({ deployment, node, placedAt: steps, readyAt }))
    taken += placed.length
    return placed.length < count ? [...placed, { deployment, count: count - placed.length }] : placed
  })
  return { ...cluster, pods }
}

// 노드 늘리기(부르기까지의 간격이 된 걸음에만 부른다, autoscale.ts): 자리 없는 파드가 뜨는 중인 노드의 자리보다 많으면 모자란 만큼 들어갈 노드를 띄운다(노드 최대까지)
export function growNodes(cluster: ClusterState, settings: NodeSettings, clock: Clock): ClusterState {
  const starting = cluster.nodes.filter((node) => node.readyAt > clock.steps).length
  const short = unplacedOf(cluster) - starting * settings.podsPerNode
  const count = Math.min(Math.ceil(short / settings.podsPerNode), settings.max - cluster.nodes.length)
  return startNodes(cluster, count, settings.startupTime, clock)
}

// 노드 줄이기: 뜬 채 비어 있은 지 "빈 노드를 지우기까지"(emptyWait)가 된 노드를 없앤다. 0 이어도 빈 걸음이 아니라 다음 걸음이다
// 어느 Deployment 의 파드라도 있으면 빈 것이 아니다. 노드 최소까지(뜨는 중인 노드도 센다), 번호가 높은 것부터
export function shrinkNodes(cluster: ClusterState, { min, emptyWait }: NodeSettings, { steps, stepSeconds }: Clock): ClusterState {
  const used = usedSeatsOf(cluster)
  const nodes = cluster.nodes.map((node) => {
    const empty = node.readyAt <= steps && !used.has(node.number)
    const emptySince = empty ? (node.emptySince ?? steps) : null
    return emptySince === node.emptySince ? node : { ...node, emptySince }
  })
  const limit = Math.max(1, stepsFor(emptyWait, stepSeconds))
  const expired = nodes.filter(({ emptySince }) => emptySince !== null && steps - emptySince >= limit)
  const removed = new Set(expired.reverse().slice(0, Math.max(0, nodes.length - min)))
  const kept = nodes.filter((node) => !removed.has(node))
  const same = kept.length === cluster.nodes.length && kept.every((node, index) => node === cluster.nodes[index])
  return same ? cluster : { ...cluster, nodes: kept }
}

// 노드 수를 노드 최소·최대 안으로. 넘친 노드는 번호가 높은 것부터 없애고(그 노드의 파드는 어느 Deployment 의 것이든 자리를 잃는다), 모자란 노드는 띄운다
export function fitNodes(cluster: ClusterState, settings: NodeSettings, clock: Clock): ClusterState {
  if (cluster.nodes.length <= settings.max) {
    return startNodes(cluster, settings.min - cluster.nodes.length, settings.startupTime, clock)
  }
  const nodes = cluster.nodes.slice(0, settings.max)
  const numbers = new Set(nodes.map(({ number }) => number))
  const pods = cluster.pods.map((pod) => (isPlaced(pod) && !numbers.has(pod.node) ? { deployment: pod.deployment, count: 1 } : pod))
  return { ...cluster, nodes, pods }
}

function startNodes(cluster: ClusterState, count: number, startupTime: number, { steps, stepSeconds }: Clock): ClusterState {
  return addNodes(cluster, count, steps + stepsFor(startupTime, stepSeconds))
}

function addNodes(cluster: ClusterState, count: number, readyAt: number): ClusterState {
  if (count <= 0) return cluster
  const started = Array.from({ length: count }, (_, index) => ({ number: cluster.nextNumber + index, readyAt, emptySince: null }))
  return { ...cluster, nodes: [...cluster.nodes, ...started], nextNumber: cluster.nextNumber + count }
}

// 상태에서 화면이 읽을 클러스터의 모습을 꺼낸다. 앞의 것(previous)과 같으면 앞의 객체를 그대로 준다(화면이 다시 그리지 않게)
export function readCluster(state: ClusterState, { podsPerNode }: NodeSettings, { steps, stepSeconds }: Clock, previous: ClusterResult | null): ClusterResult {
  const placed = new Map<number, PlacedPod[]>(state.nodes.map(({ number }) => [number, []]))
  let pending: PendingPods[] = []
  for (const pod of state.pods) {
    if (isPlaced(pod)) placed.get(pod.node)?.push(pod)
    else pending = withPending(pending, pod)
  }
  const nodes = state.nodes.map(({ number, readyAt }) => ({
    number,
    up: readyAt <= steps,
    upAt: readyAt * stepSeconds,
    pods: (placed.get(number) ?? [])
      .sort((a, b) => a.placedAt - b.placedAt)
      .map(({ deployment, readyAt }): PodResult => ({ deployment, phase: readyAt <= steps ? 'running' : 'starting' })),
  }))
  const cluster: ClusterResult = { podsPerNode, nodes, pending }
  return previous !== null && isSameCluster(previous, cluster) ? previous : cluster
}

// 클러스터의 모습에서 Deployment 하나의 파드 수
export function podsIn({ nodes, pending }: ClusterResult, deployment: string): Omit<PodReading, 'canGrow'> {
  let count = 0
  let starting = 0
  for (const { pods } of nodes) {
    for (const pod of pods) {
      if (pod.deployment !== deployment) continue
      if (pod.phase === 'running') count += 1
      else starting += 1
    }
  }
  return { count, starting, unplaced: pendingIn(pending.filter((pods) => pods.deployment === deployment)) }
}

// 자리 없는 파드 묶음들의 파드 수
export function pendingIn(pending: readonly PendingPods[]): number {
  return pending.reduce((total, { count }) => total + count, 0)
}

// Deployment 하나의 파드 수와 늘어날 것이 남아 있는가. podMax 는 파드 최대이고, 자동 확장이 꺼져 있으면 null(늘어날 것이 없다)
// 놓일 곳이 생길 수 있는가는 클러스터로 본다: 빈자리가 있거나 노드 수가 노드 최대보다 적다(SPEC-010)
export function readPods(cluster: ClusterResult, deployment: string, podMax: number | null, nodeMax: number): PodReading {
  const pods = podsIn(cluster, deployment)
  const { count, starting, unplaced } = pods
  const { nodes, podsPerNode } = cluster
  const canAddNode = nodes.length < nodeMax
  const canGrow =
    podMax !== null &&
    (starting > 0 ||
      (unplaced > 0 && (canAddNode || nodes.some(({ up }) => !up))) || // 노드를 부르기까지 기다리는 동안도
      (count + starting + unplaced < podMax && (canAddNode || nodes.some(({ up, pods }) => up && pods.length < podsPerNode))))
  return { ...pods, canGrow }
}

function isSameCluster(a: ClusterResult, b: ClusterResult): boolean {
  return (
    a.podsPerNode === b.podsPerNode &&
    sameItems(a.pending, b.pending, (pods, other) => pods.deployment === other.deployment && pods.count === other.count) &&
    sameItems(
      a.nodes,
      b.nodes,
      (node, other) =>
        node.number === other.number &&
        node.up === other.up &&
        node.upAt === other.upAt &&
        sameItems(node.pods, other.pods, (pod, otherPod) => pod.deployment === otherPod.deployment && pod.phase === otherPod.phase),
    )
  )
}

function sameItems<T>(a: readonly T[], b: readonly T[], isSame: (item: T, other: T) => boolean): boolean {
  return a.length === b.length && a.every((item, index) => isSame(item, b[index]))
}

// 뜬 노드의 빈자리마다 그 노드의 번호, 번호가 낮은 것부터
function freeSeatsOf(cluster: ClusterState, podsPerNode: number, steps: number): number[] {
  const used = usedSeatsOf(cluster)
  return cluster.nodes
    .filter((node) => node.readyAt <= steps)
    .flatMap(({ number }) => Array.from({ length: podsPerNode - (used.get(number) ?? 0) }, () => number))
}

// 노드마다 놓인 파드 수. 파드가 없는 노드는 들어 있지 않다
function usedSeatsOf({ pods }: ClusterState): Map<number, number> {
  const used = new Map<number, number>()
  for (const pod of pods) if (isPlaced(pod)) used.set(pod.node, (used.get(pod.node) ?? 0) + 1)
  return used
}

// 초를 걸음 수로(올림). 나누기의 아주 작은 오차로 정수를 살짝 넘어 한 걸음 더 세지 않게 1e-9 를 뺀다
export function stepsFor(seconds: number, stepSeconds: number): number {
  return Math.ceil(seconds / stepSeconds - 1e-9)
}
