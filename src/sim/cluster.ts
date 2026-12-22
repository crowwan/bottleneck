// 클러스터: 컴퓨트 하나의 파드와 노드 (SPEC-006 "말"·"처음 상태"·"한 걸음에서"). 노드가 있는 제품(EKS)에만 있다
// 상태(ClusterState)와 그것을 바꾸는 순수 함수들, 화면이 읽을 모습(ClusterResult)이 여기 있다. 언제 부르는지(차례)는 autoscale.ts 가 정한다
// 바뀐 것이 없으면 받은 객체를 그대로 돌려준다
//
// 파드·노드가 도는 중인지·뜬 것인지는 따로 적지 않고 그렇게 되는 걸음(readyAt)과 지금 걸음을 견줘 정한다
import type { NodeSettings } from './architecture'

// 노드에 놓인 파드
export type PlacedPod = {
  readonly node: number // 놓인 노드의 번호
  readonly placedAt: number // 놓인 걸음
  readonly readyAt: number // 도는 중이 되는 걸음
}

export type ClusterNode = {
  readonly number: number // 뜬 차례. 다시 쓰지 않는다
  readonly readyAt: number // 뜬 것이 되는 걸음. 처음 상태의 노드는 0(늘 떠 있던 것), 띄운 노드는 늘 1 이상이다
  readonly emptySince: number | null // 뜬 채 비기 시작한 걸음. 뜨는 중이거나 파드가 있으면 null
}

export type ClusterState = {
  // 한 번이라도 놓인 파드, 만든 차례. null 은 노드가 없어져 자리를 잃은 것(자리 없음)
  readonly pods: readonly (PlacedPod | null)[]
  // 아직 한 번도 놓이지 않은 파드 수(자리 없음). pods 의 어느 것보다 나중에 만든 것이다
  // 개수에는 위 끝이 없어(100만도 된다) 목록으로 두지 않는다. pods 는 노드 최대 × 노드당 파드 수를 넘지 않는다
  readonly waiting: number
  readonly nodes: readonly ClusterNode[] // 번호 차례
  readonly nextNumber: number // 다음에 뜰 노드의 번호
}

export type PodPhase = 'running' | 'starting'

// 화면이 읽을 클러스터의 모습(ElementResult.cluster). 도는 중·뜨는 중인 파드의 수는 ElementResult 의 count·starting 이다
export type ClusterResult = {
  readonly unplaced: number // 자리 없는 파드 수
  readonly podsPerNode: number // 노드당 파드 수. 빈자리 = 이것 − 놓인 파드 수
  readonly nodes: readonly {
    readonly number: number
    readonly up: boolean // 뜬 것인가. 아니면 뜨는 중
    readonly upAt: number // 뜬 것이 되는 시각(초). 처음 상태의 노드는 0
    readonly pods: readonly PodPhase[] // 놓인 파드의 상태, 놓인 차례
  }[]
  readonly canGrow: boolean // 늘어날 것이 남아 있는가(SPEC-006 "늘리는 동안의 표시")
}

export type Clock = {
  readonly steps: number // 이번 걸음을 마친 뒤의 걸은 수
  readonly stepSeconds: number
}

// 처음 상태: 파드가 다 들어갈 만큼의 노드가 이미 떠 있고, 번호가 낮은 노드부터 채운 파드가 모두 도는 중이다
// 노드 최대까지 채우고 남은 파드는 자리 없음이다
export function initialCluster(podCount: number, { podsPerNode, min, max }: NodeSettings, steps: number): ClusterState {
  const nodeCount = Math.min(max, Math.max(min, Math.ceil(podCount / podsPerNode)))
  const placed = Math.min(podCount, nodeCount * podsPerNode)
  return {
    pods: Array.from({ length: placed }, (_, index) => ({
      node: Math.floor(index / podsPerNode) + 1,
      placedAt: steps,
      readyAt: steps,
    })),
    waiting: podCount - placed,
    nodes: Array.from({ length: nodeCount }, (_, index) => ({
      number: index + 1,
      readyAt: 0,
      emptySince: index * podsPerNode < placed ? null : steps,
    })),
    nextNumber: nodeCount + 1,
  }
}

// 파드 수. 세 상태를 모두 센다
export function podCountOf({ pods, waiting }: ClusterState): number {
  return pods.length + waiting
}

function unplacedOf({ pods, waiting }: ClusterState): number {
  return waiting + pods.reduce((total, pod) => (pod === null ? total + 1 : total), 0)
}

// 파드를 만든다. 놓기 전이라 자리 없음이다
export function createPods(cluster: ClusterState, count: number): ClusterState {
  return { ...cluster, waiting: cluster.waiting + count }
}

// 파드를 없앤다: 가장 나중에 만든 것부터
export function removePods(cluster: ClusterState, count: number): ClusterState {
  const fromWaiting = Math.min(cluster.waiting, count)
  const kept = Math.max(0, cluster.pods.length - (count - fromWaiting))
  return { ...cluster, waiting: cluster.waiting - fromWaiting, pods: cluster.pods.slice(0, kept) }
}

// 놓기: 자리 없는 파드를 만든 차례대로, 뜬 노드 가운데 번호가 가장 낮은 노드의 빈자리에
export function placePods(cluster: ClusterState, podsPerNode: number, podStartupTime: number, { steps, stepSeconds }: Clock): ClusterState {
  const unplaced = unplacedOf(cluster)
  if (unplaced === 0) return cluster

  const used = usedSeatsOf(cluster)
  const seats = cluster.nodes
    .filter((node) => node.readyAt <= steps)
    .flatMap(({ number }) => Array.from({ length: podsPerNode - (used.get(number) ?? 0) }, () => number))
    .slice(0, unplaced)
  if (seats.length === 0) return cluster

  const readyAt = steps + stepsFor(podStartupTime, stepSeconds)
  let taken = 0
  const place = (pod: PlacedPod | null): PlacedPod | null => {
    if (pod !== null || taken >= seats.length) return pod
    const node = seats[taken]
    taken += 1
    return { node, placedAt: steps, readyAt }
  }
  // 자리를 잃은 것이 아직 놓이지 않은 것보다 먼저 만든 것이다
  const placed = cluster.pods.map(place)
  const fromWaiting = seats.slice(taken).map((node) => ({ node, placedAt: steps, readyAt }))
  return { ...cluster, pods: [...placed, ...fromWaiting], waiting: cluster.waiting - fromWaiting.length }
}

// 노드 늘리기(부르기까지의 간격이 된 걸음에만 부른다, autoscale.ts): 자리 없는 파드가 뜨는 중인 노드의 자리보다 많으면 모자란 만큼 들어갈 노드를 띄운다(노드 최대까지)
export function growNodes(cluster: ClusterState, settings: NodeSettings, clock: Clock): ClusterState {
  const starting = cluster.nodes.filter((node) => node.readyAt > clock.steps).length
  const short = unplacedOf(cluster) - starting * settings.podsPerNode
  const count = Math.min(Math.ceil(short / settings.podsPerNode), settings.max - cluster.nodes.length)
  return startNodes(cluster, count, settings.startupTime, clock)
}

// 노드 줄이기: 뜬 채 비어 있은 지 "빈 노드를 지우기까지"(emptyWait)가 된 노드를 없앤다. 0 이어도 빈 걸음이 아니라 다음 걸음이다
// 노드 최소까지(뜨는 중인 노드도 센다), 번호가 높은 것부터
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

// 노드 수를 노드 최소·최대 안으로. 넘친 노드는 번호가 높은 것부터 없애고(그 노드의 파드는 자리를 잃는다), 모자란 노드는 띄운다
export function fitNodes(cluster: ClusterState, settings: NodeSettings, clock: Clock): ClusterState {
  if (cluster.nodes.length <= settings.max) {
    return startNodes(cluster, settings.min - cluster.nodes.length, settings.startupTime, clock)
  }
  const nodes = cluster.nodes.slice(0, settings.max)
  const numbers = new Set(nodes.map(({ number }) => number))
  return { ...cluster, nodes, pods: cluster.pods.map((pod) => (pod !== null && numbers.has(pod.node) ? pod : null)) }
}

function startNodes(cluster: ClusterState, count: number, startupTime: number, { steps, stepSeconds }: Clock): ClusterState {
  if (count <= 0) return cluster
  const readyAt = steps + stepsFor(startupTime, stepSeconds)
  const started = Array.from({ length: count }, (_, index) => ({ number: cluster.nextNumber + index, readyAt, emptySince: null }))
  return { ...cluster, nodes: [...cluster.nodes, ...started], nextNumber: cluster.nextNumber + count }
}

export type ClusterReading = {
  readonly count: number // 도는 중인 파드 수
  readonly starting: number // 뜨는 중인 파드 수
  readonly cluster: ClusterResult
}

// 상태에서 화면이 읽을 모습을 꺼낸다. podMax 는 파드 최대이고, 자동 확장이 꺼져 있으면 null(늘어날 것이 없다)
// 모습이 앞의 것(previous)과 같으면 앞의 cluster 객체를 그대로 준다(화면이 다시 그리지 않게)
export function readCluster(
  state: ClusterState,
  { podsPerNode, max }: NodeSettings,
  podMax: number | null,
  { steps, stepSeconds }: Clock,
  previous: ClusterResult | null,
): ClusterReading {
  const placed = new Map<number, PlacedPod[]>(state.nodes.map(({ number }) => [number, []]))
  let running = 0
  for (const pod of state.pods) {
    if (pod === null) continue
    placed.get(pod.node)?.push(pod)
    if (pod.readyAt <= steps) running += 1
  }
  const nodes = state.nodes.map(({ number, readyAt }) => ({
    number,
    up: readyAt <= steps,
    upAt: readyAt * stepSeconds,
    pods: (placed.get(number) ?? []).sort((a, b) => a.placedAt - b.placedAt).map((pod): PodPhase => (pod.readyAt <= steps ? 'running' : 'starting')),
  }))

  const unplaced = unplacedOf(state)
  const starting = podCountOf(state) - unplaced - running
  const hasSeat = nodes.some(({ up, pods }) => up && pods.length < podsPerNode)
  const canGrow =
    podMax !== null &&
    (starting > 0 ||
      (unplaced > 0 && (nodes.some(({ up }) => !up) || nodes.length < max)) || // 노드를 부르기까지 기다리는 동안도
      (podCountOf(state) < podMax && (hasSeat || nodes.length < max)))

  const cluster: ClusterResult = { unplaced, podsPerNode, nodes, canGrow }
  return { count: running, starting, cluster: previous !== null && isSameCluster(previous, cluster) ? previous : cluster }
}

function isSameCluster(a: ClusterResult, b: ClusterResult): boolean {
  return (
    a.unplaced === b.unplaced &&
    a.podsPerNode === b.podsPerNode &&
    a.canGrow === b.canGrow &&
    a.nodes.length === b.nodes.length &&
    a.nodes.every((node, index) => {
      const other = b.nodes[index]
      return (
        node.number === other.number &&
        node.up === other.up &&
        node.upAt === other.upAt &&
        node.pods.length === other.pods.length &&
        node.pods.every((phase, seat) => phase === other.pods[seat])
      )
    })
  )
}

// 노드마다 놓인 파드 수. 파드가 없는 노드는 들어 있지 않다
function usedSeatsOf({ pods }: ClusterState): Map<number, number> {
  const used = new Map<number, number>()
  for (const pod of pods) if (pod !== null) used.set(pod.node, (used.get(pod.node) ?? 0) + 1)
  return used
}

// 초를 걸음 수로(올림). 나누기의 아주 작은 오차로 정수를 살짝 넘어 한 걸음 더 세지 않게 1e-9 를 뺀다
export function stepsFor(seconds: number, stepSeconds: number): number {
  return Math.ceil(seconds / stepSeconds - 1e-9)
}
