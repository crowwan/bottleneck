// 클러스터: 노드와 거기 놓인 모든 Deployment 의 파드 (SPEC-006 "말", SPEC-010 "처음 상태"·"한 걸음에서"). 문서에 하나다
// 파드가 노드에 들어가는지는 요청량과 인스턴스 종류로 room.ts 가 잰다(SPEC-012 "자리를 재는 법"). 같은 Deployment 의 파드는 크기가 같아 자리 없는 묶음 단위로 담는다
// 상태(ClusterState)와 그것을 바꾸는 순수 함수들, 화면이 읽을 모습(ClusterResult·PodReading)이 여기 있다. 언제 부르는지(차례)는 autoscale.ts 가 정한다
// 바뀐 것이 없으면 받은 객체를 그대로 돌려준다
//
// 파드·노드의 상태는 따로 적지 않고 그렇게 되는 걸음(startedAt·readyAt·goneAt)과 지금 걸음을 견줘 정한다. 때는 놓이거나 없어질 때 정해지고 뒤에 설정을 바꿔도 그대로다
//
// 일어난 일(happenings.ts, SPEC-023)은 바꾸는 함수가 마지막 인자 note 로 알린다. 돌려주는 상태는 note 와 상관없다
import type { AutoscaleSettings, InstanceType, NodeSettings, PodRequests } from './architecture'
import { unnoted, type Note, type PodRun, type Shortage } from './happenings'
import { emptyRoomOf, fits, lacksOf, nodesNeeded, packPods, roomAfter, type Bin } from './room'

// Deployment 의 요청량을 찾는다. 클러스터에 파드가 있는 Deployment 는 모두 있어야 한다
export type RequestsOf = (deployment: string) => PodRequests

// 놓인 파드가 언제 뜨고 준비되는가(SPEC-022 "값")
export type PodStart = Pick<AutoscaleSettings, 'startupTime' | 'readyTime'>

// 노드에 놓인 파드
export type PlacedPod = {
  readonly deployment: string // 어느 Deployment 의 것인가(요소 id)
  readonly version: number // 어느 버전의 파드인가(SPEC-024). 버전마다 ReplicaSet 이 하나다
  readonly serial: number // 이 파드의 번호: 그 클러스터에서 만든 차례(SPEC-023). 계산은 보지 않고, 이름이 여기서 나온다
  readonly node: number // 놓인 노드의 번호
  readonly placedAt: number // 놓인 걸음
  readonly startedAt: number // 컨테이너가 뜨는 걸음(Running 0/1)
  readonly readyAt: number // 준비되어 요청을 받는 걸음(Running 1/1)
  readonly goneAt?: number // 사라지는 걸음. 있으면 Terminating 이다: 요청을 받지 않고 수에 들지 않지만 노드의 자리는 차지한다
}

// 자리 없는(Pending) 파드 여럿: 한 Deployment 가 이어서 만든 것. 개수에는 위 끝이 없어(100만도 된다) 하나씩 두지 않고 수로 둔다
export type PendingPods = {
  readonly deployment: string
  readonly version: number
  readonly count: number // 1 이상
}

// 처음 상태로 들일 파드. 버전을 적지 않으면 첫 버전이다
export type PodDemand = Omit<PendingPods, 'version'> & { readonly version?: number }

export const FIRST_VERSION = 1

// 상태가 드는 자리 없는 파드: 번호가 first 부터 count 개 이어진다
type WaitingPods = PendingPods & { readonly first: number }

export type ClusterNode = {
  readonly number: number // 뜬 차례. 다시 쓰지 않는다
  readonly readyAt: number // 뜬 것이 되는 걸음. 처음 상태로 맞추며 둔 노드는 0(늘 떠 있던 것), 띄운 노드는 늘 1 이상이다
  readonly emptySince: number | null // 뜬 채 비기 시작한 걸음. 뜨는 중이거나 파드가 있으면 null
}

export type ClusterState = {
  // 모든 Deployment 의 파드(Terminating 인 것도), 만든 차례. 놓인 것은 하나씩이라 노드 최대 × 파드 수 상한을 넘지 않는다
  readonly pods: readonly (PlacedPod | WaitingPods)[]
  readonly nodes: readonly ClusterNode[] // 번호 차례
  readonly nextNumber: number // 다음에 뜰 노드의 번호
  readonly nextSerial: number // 다음에 만들 파드의 번호. 다시 쓰지 않는다
}

// 노드에 놓인 파드의 상태(SPEC-022 "상태 다섯"). 다섯째 Pending 은 놓이지 않은 것이라 ClusterResult.pending 에 수로 있다
export type PodPhase =
  | 'starting' // ContainerCreating
  | 'notReady' // Running 0/1
  | 'running' // Running 1/1(Ready). 요청을 받는 것은 이것뿐이다
  | 'terminating' // Terminating

// 화면이 읽을 클러스터의 모습(SimResult.cluster)
export type ClusterResult = {
  readonly instanceType: InstanceType // 노드 한 대의 크기(instances.ts). 남은 양 = 줄 수 있는 양 − used
  readonly nodes: readonly {
    readonly number: number
    readonly up: boolean // 뜬 것인가. 아니면 뜨는 중
    readonly upAt: number // 뜬 것이 되는 시각(초). 처음 상태로 맞추며 둔 노드는 0
    readonly used: PodRequests // 놓인 파드의 요청량 합(Terminating 인 것도). 뜨는 중인 노드는 0
    readonly pods: readonly PodResult[] // 놓인 파드(Terminating 인 것도), 놓인 차례
  }[]
  readonly pending: readonly PendingPods[] // 자리 없는 파드, 만든 차례. 이웃한 둘은 Deployment 나 버전이 다르다
}

export type PodResult = {
  readonly deployment: string // 요소 id
  readonly version: number
  readonly phase: PodPhase
}

// Deployment 하나의 파드 수와 늘어날 것이 남아 있는가. 요소의 결과(ElementResult)에 그대로 나간다
export type PodReading = {
  readonly count: number // Running 1/1
  readonly starting: number // ContainerCreating
  readonly notReady: number // Running 0/1
  readonly unplaced: number // Pending
  readonly terminating: number // Terminating. replicas 에 들지 않는다(앞의 넷을 더한 것이 replicas 다)
  readonly canGrow: boolean // 늘어날 것이 남아 있는가(SPEC-006 "늘리는 동안의 표시")
}

export type Clock = {
  readonly steps: number // 이번 걸음을 마친 뒤의 걸은 수. 리전이 장애로 멈춘 걸음(SPEC-020)은 세지 않는다
  readonly stepSeconds: number
  readonly pause?: { readonly from: number; readonly steps: number } // 장애로 멈춘 첫 걸음과 멈춘 걸음 수. 걸은 수를 시각으로 바꿀 때 더한다
}

// 이 시계로 그 걸음이 되는 시각(초). "끝까지" 멈추면 멈춘 뒤의 걸음은 오지 않는다
export function timeOf(step: number, { stepSeconds, pause }: Clock): number {
  return (pause !== undefined && step >= pause.from ? step + pause.steps : step) * stepSeconds
}

// 처음 상태: 파드가 다 들어갈 만큼의 노드가 이미 떠 있고, 번호가 낮은 노드부터 처음 들어가는 곳에 담은 파드가 모두 도는 중이다
// 담는 차례는 받은 차례(요소 목록의 차례)다. 노드 최대까지 두고도 들어가지 못한 파드는 자리 없음이다
// 돌다가 다시 맞출 때는 파드의 번호(nextSerial)를 이어 받는다: 앞의 파드와 이름이 겹치지 않게
export function initialCluster(demands: readonly PodDemand[], settings: NodeSettings, requestsOf: RequestsOf, steps: number, nextSerial = 1): ClusterState {
  const base = addNodes({ pods: [], nodes: [], nextNumber: 1, nextSerial }, Math.min(settings.min, settings.max), 0)
  const filled = demands.reduce((cluster, demand) => admitPods(cluster, demand, settings, requestsOf, steps), base)
  const occupied = occupiedNodesOf(filled)
  return { ...filled, nodes: filled.nodes.map((node) => (occupied.has(node.number) ? node : { ...node, emptySince: steps })) }
}

// Deployment 하나의 파드를 처음 상태로 들인다(SPEC-010 "도는 중에 설정을 바꾸면"): 모두 도는 중으로, 뜬 노드 가운데 번호가 낮은 노드의 들어가는 곳부터.
// 모자라면 이미 뜬 노드를 더 둔다. 노드 최대(뜨는 중인 노드도 센다)를 넘는 것과 빈 노드에도 들어가지 않는 것은 만든 차례의 끝에서 자리 없음으로 기다린다
// 그 Deployment 의 앞 파드는 이미 없어야 한다. 다른 Deployment 의 것은 자리 없는 것까지 그대로다
export function admitPods(cluster: ClusterState, { deployment, count, version = FIRST_VERSION }: PodDemand, { instanceType, max }: NodeSettings, requestsOf: RequestsOf, steps: number): ClusterState {
  if (count === 0) return cluster
  const requests = requestsOf(deployment)
  const seated = packPods(upBinsOf(cluster, instanceType, requestsOf, steps), requests, count)
  const added = Math.min(nodesNeeded(instanceType, requests, count - seated.length), max - cluster.nodes.length)
  const roomy = addNodes(cluster, added, 0)
  const newBins = roomy.nodes.slice(cluster.nodes.length).map(({ number }) => emptyBin(number, instanceType))
  const numbers = [...seated, ...packPods(newBins, requests, count - seated.length)]
  const first = cluster.nextSerial
  const placed = numbers.map((node, index): PlacedPod => ({ deployment, version, serial: first + index, node, placedAt: steps, startedAt: steps, readyAt: steps }))
  const left = count - placed.length
  const waiting = left > 0 ? [{ deployment, version, first: first + placed.length, count: left }] : []
  return { ...roomy, pods: [...roomy.pods, ...placed, ...waiting], nextSerial: first + count }
}

// Deployment 하나의 파드 수(replicas). Terminating 인 것은 세지 않는다
export function podCountOf({ pods }: ClusterState, deployment: string): number {
  return pods.reduce((total, pod) => (pod.deployment === deployment && !isTerminating(pod) ? total + sizeOf(pod) : total), 0)
}

// 그 버전의 파드 수와 그 가운데 Ready 인 수. Terminating 인 것은 세지 않는다
export function countOfVersion({ pods }: ClusterState, deployment: string, version: number, steps: number): { readonly count: number; readonly ready: number } {
  let count = 0
  let ready = 0
  for (const pod of pods) {
    if (pod.deployment !== deployment || pod.version !== version || isTerminating(pod)) continue
    count += sizeOf(pod)
    if (isReady(pod, steps)) ready += 1
  }
  return { count, ready }
}

function isReady(pod: PlacedPod | WaitingPods, steps: number): boolean {
  return isPlaced(pod) && pod.readyAt <= steps && pod.goneAt === undefined
}

function isPlaced(pod: PlacedPod | WaitingPods): pod is PlacedPod {
  return 'node' in pod
}

function isTerminating(pod: PlacedPod | WaitingPods): boolean {
  return isPlaced(pod) && pod.goneAt !== undefined
}

function sizeOf(pod: PlacedPod | WaitingPods): number {
  return isPlaced(pod) ? 1 : pod.count
}

// 파드를 만든다. 놓기 전이라 자리 없음이다. 번호가 바로 앞의 자리 없는 파드와 이어지고 버전이 같으면 수로 합친다
export function createPods(cluster: ClusterState, deployment: string, count: number, version = FIRST_VERSION): ClusterState {
  const { pods, nextSerial: first } = cluster
  const last = pods.at(-1)
  const joins = last !== undefined && !isPlaced(last) && last.deployment === deployment && last.version === version && last.first + last.count === first
  const next = joins ? [...pods.slice(0, -1), { ...last, count: last.count + count }] : [...pods, { deployment, version, first, count }]
  return { ...cluster, pods: next, nextSerial: first + count }
}

// 그 Deployment 의 파드를 없앤다: 가장 나중에 만든 것부터. 다른 Deployment 의 것과 이미 Terminating 인 것은 그대로다
// only: 배포가 그 버전의 것만, 또는 그 가운데 Ready 가 아닌 것만 없앨 때(SPEC-024)
// 자리 없는 파드는 바로 사라지고, 놓인 파드는 끝나는 시간(terminationTime) 동안 Terminating 으로 남는다. 0초면 바로 사라진다
export function removePods(
  cluster: ClusterState,
  deployment: string,
  count: number,
  terminationTime: number,
  { steps, stepSeconds }: Clock,
  note: Note = unnoted,
  only: { readonly version: number; readonly unready?: boolean } | null = null,
): ClusterState {
  if (count === 0) return cluster
  const isWanted = (pod: PlacedPod | WaitingPods) => only === null || (pod.version === only.version && !(only.unready && isReady(pod, steps)))
  const goneAt = steps + stepsFor(terminationTime, stepSeconds)
  let left = count
  const kept: (PlacedPod | WaitingPods)[] = []
  const killed: PlacedPod[] = []
  for (const pod of [...cluster.pods].reverse()) {
    if (pod.deployment !== deployment || left === 0 || isTerminating(pod) || !isWanted(pod)) {
      kept.push(pod)
      continue
    }
    const size = sizeOf(pod)
    const removed = Math.min(size, left)
    left -= removed
    if (isPlaced(pod)) {
      killed.push(pod)
      if (goneAt > steps) kept.push({ ...pod, goneAt })
    } else if (removed < size) kept.push({ ...pod, count: size - removed })
  }
  // 배포가 아닐 때는 Terminating 이 아닌 파드가 모두 한 버전이다
  if (killed.length > 0) note({ type: 'killed', deployment, version: killed[0].version, pods: runsOf(killed.map(({ serial }) => serial)) })
  return { ...cluster, pods: kept.reverse() }
}

// 끝난 파드 치우기: 끝나는 시간이 지난 Terminating 파드가 사라지고 자리가 빈다
export function clearGonePods(cluster: ClusterState, steps: number): ClusterState {
  const stays = (pod: PlacedPod | WaitingPods) => !isPlaced(pod) || pod.goneAt === undefined || pod.goneAt > steps
  return cluster.pods.every(stays) ? cluster : { ...cluster, pods: cluster.pods.filter(stays) }
}

// 이 걸음에 때가 된 것을 알린다: 뜬 노드와 컨테이너가 뜬 파드. 상태는 때를 견줘 정하므로 바꿀 것이 없다
// 놓이거나 띄운 걸음에 바로 뜨는 것(0초)은 그 자리(placePods · startNodes)가 알린다
export function noteArrivals({ nodes, pods }: ClusterState, steps: number, note: Note): void {
  for (const { number, readyAt } of nodes) if (readyAt === steps) note({ type: 'nodeReady', node: number })
  for (const pod of pods) {
    if (isPlaced(pod) && pod.startedAt === steps && !isTerminating(pod)) note({ type: 'started', deployment: pod.deployment, version: pod.version, pods: [{ first: pod.serial, count: 1 }] })
  }
}

// 문서에서 나간 Deployment 의 파드를 모두 없앤다. 있던 자리는 빈자리가 된다
export function keepDeployments(cluster: ClusterState, stays: (deployment: string) => boolean): ClusterState {
  return cluster.pods.every(({ deployment }) => stays(deployment)) ? cluster : { ...cluster, pods: cluster.pods.filter(({ deployment }) => stays(deployment)) }
}

// 놓기: 자리 없는 파드를 어느 Deployment 의 것이든 만든 차례대로, 뜬 노드 가운데 번호가 가장 낮은 들어가는 노드에
// 어느 노드에도 들어가지 않으면 그대로 기다리고 다음 것으로 넘어간다: 큰 파드가 기다리는 동안 뒤의 작은 파드가 먼저 놓일 수 있다
// 파드가 뜨고 준비되는 시간은 Deployment 마다 다르다
export function placePods(
  cluster: ClusterState,
  { instanceType }: NodeSettings,
  requestsOf: RequestsOf,
  startOf: (deployment: string) => PodStart,
  { steps, stepSeconds }: Clock,
  note: Note = unnoted,
): ClusterState {
  if (cluster.pods.every(isPlaced)) return cluster

  const bins = upBinsOf(cluster, instanceType, requestsOf, steps)
  let placedAny = false
  const pods = cluster.pods.flatMap((pod): (PlacedPod | WaitingPods)[] => {
    if (isPlaced(pod)) return [pod]
    const { deployment, version, first, count } = pod
    const numbers = packPods(bins, requestsOf(deployment), count)
    if (numbers.length === 0) return [pod]
    placedAny = true
    const { startupTime, readyTime } = startOf(deployment)
    const startedAt = steps + stepsFor(startupTime, stepSeconds)
    const readyAt = startedAt + stepsFor(readyTime, stepSeconds)
    const placed = numbers.map((node, index): PlacedPod => ({ deployment, version, serial: first + index, node, placedAt: steps, startedAt, readyAt }))
    for (const { node, run } of runsByNode(numbers, first)) note({ type: 'placed', deployment, version, pods: [run], node })
    if (startedAt === steps) note({ type: 'started', deployment, version, pods: [{ first, count: placed.length }] })
    return placed.length < count ? [...placed, { deployment, version, first: first + placed.length, count: count - placed.length }] : placed
  })
  return placedAny ? { ...cluster, pods } : cluster
}

// 놓은 뒤에도 자리 없는 파드를 알린다. 번호가 from 부터인 것만 본다(그 앞의 것은 앞에서 알렸다). 뜬 노드는 모두 무엇인가가 모자란다
export function noteNotPlaced(cluster: ClusterState, { instanceType }: NodeSettings, requestsOf: RequestsOf, steps: number, from: number, note: Note): void {
  if (cluster.nextSerial <= from) return
  const waiting = cluster.pods.flatMap((pod) => (isPlaced(pod) || pod.first + pod.count <= from ? [] : [pod]))
  if (waiting.length === 0) return
  const rooms = upBinsOf(cluster, instanceType, requestsOf, steps).map(({ room }) => room)
  for (const { deployment, version, first, count } of waiting) {
    const requests = requestsOf(deployment)
    const lacks = rooms.flatMap((room) => lacksOf(room, requests))
    const countOf = (kind: keyof Shortage) => lacks.filter((lack) => lack === kind).length
    const start = Math.max(first, from)
    note({
      type: 'notPlaced',
      deployment,
      version,
      pods: [{ first: start, count: first + count - start }],
      upNodes: rooms.length,
      shortage: { cpu: countOf('cpu'), memory: countOf('memory'), pods: countOf('pods') },
      tooLarge: !fits(emptyRoomOf(instanceType), requests),
    })
  }
}

// 노드 늘리기(부르기까지의 간격이 된 걸음에만 부른다, autoscale.ts): 자리 없는 파드를 만든 차례대로 뜨는 중인 노드에, 모자라면 새 빈 노드에 담아 보고 새로 든 만큼 띄운다(노드 최대까지)
// 빈 노드에도 들어가지 않는 파드는 노드를 부르지 않는다
export function growNodes(cluster: ClusterState, settings: NodeSettings, requestsOf: RequestsOf, clock: Clock, note: Note = unnoted): ClusterState {
  const { method, instanceType, max } = settings
  const bins = cluster.nodes.filter((node) => node.readyAt > clock.steps).map(({ number }) => emptyBin(number, instanceType))
  const causes: { deployment: string; version: number; node: number; run: PodRun }[] = [] // 새 노드마다 그것을 부른 파드
  const uncalled: { deployment: string; version: number; run: PodRun }[] = [] // 노드 최대라 부르지 못한 파드
  let called = 0
  for (const pod of cluster.pods) {
    if (isPlaced(pod)) continue
    const { deployment, version } = pod
    const requests = requestsOf(deployment)
    const expected = packPods(bins, requests, pod.count).length
    const left = pod.count - expected
    const needed = nodesNeeded(instanceType, requests, left)
    const more = Math.min(needed, max - cluster.nodes.length - called)
    const newBins = Array.from({ length: Math.max(0, more) }, (_, index) => emptyBin(cluster.nextNumber + called + index, instanceType))
    const first = pod.first + expected
    const numbers = packPods(newBins, requests, left)
    causes.push(...runsByNode(numbers, first).map((cause) => ({ deployment, version, ...cause })))
    if (needed > 0 && numbers.length < left) uncalled.push({ deployment, version, run: { first: first + numbers.length, count: left - numbers.length } })
    bins.push(...newBins)
    called += newBins.length
  }
  const from = cluster.nodes.length
  for (const { deployment, version, node, run } of causes) note({ type: 'nodeCalled', deployment, version, pods: [run], node, method, from, to: from + called, max })
  // 하나라도 불렀으면 부르지 못한 파드는 알리지 않는다(Cluster Autoscaler 와 같다)
  if (called === 0) for (const { deployment, version, run } of uncalled) note({ type: 'nodeCapped', deployment, version, pods: [run], method })
  return startNodes(cluster, called, settings, clock, note)
}

// 노드 줄이기: 뜬 채 비어 있은 지 "빈 노드를 지우기까지"(emptyWait)가 된 노드를 없앤다. 0 이어도 빈 걸음이 아니라 다음 걸음이다
// 어느 Deployment 의 파드라도 있으면(Terminating 인 것도) 빈 것이 아니다. 노드 최소까지(뜨는 중인 노드도 센다), 번호가 높은 것부터
export function shrinkNodes(cluster: ClusterState, { method, min, emptyWait }: NodeSettings, { steps, stepSeconds }: Clock, note: Note = unnoted): ClusterState {
  const occupied = occupiedNodesOf(cluster)
  const nodes = cluster.nodes.map((node) => {
    const empty = node.readyAt <= steps && !occupied.has(node.number)
    const emptySince = empty ? (node.emptySince ?? steps) : null
    return emptySince === node.emptySince ? node : { ...node, emptySince }
  })
  const limit = Math.max(1, stepsFor(emptyWait, stepSeconds))
  const expired = nodes.filter(({ emptySince }) => emptySince !== null && steps - emptySince >= limit)
  const removed = new Set(expired.reverse().slice(0, Math.max(0, nodes.length - min)))
  const kept = nodes.filter((node) => !removed.has(node))
  if (removed.size > 0) for (const node of nodes) if (removed.has(node)) note({ type: 'nodeRemoved', node: node.number, method })
  const same = kept.length === cluster.nodes.length && kept.every((node, index) => node === cluster.nodes[index])
  return same ? cluster : { ...cluster, nodes: kept }
}

// 노드 수를 노드 최소·최대 안으로. 넘친 노드는 번호가 높은 것부터 없애고(그 노드의 파드는 어느 Deployment 의 것이든 자리를 잃고, Terminating 이던 것은 사라진다), 모자란 노드는 띄운다
// 자리를 잃은 파드는 새 번호를 받는다: 쿠버네티스의 파드는 노드를 옮기지 못하고, 그 대신 새 파드가 만들어진다
export function fitNodes(cluster: ClusterState, settings: NodeSettings, clock: Clock, note: Note = unnoted): ClusterState {
  if (cluster.nodes.length <= settings.max) {
    return startNodes(cluster, settings.min - cluster.nodes.length, settings, clock, note)
  }
  const nodes = cluster.nodes.slice(0, settings.max)
  const numbers = new Set(nodes.map(({ number }) => number))
  let { nextSerial } = cluster
  const pods = cluster.pods.flatMap((pod): (PlacedPod | WaitingPods)[] => {
    if (!isPlaced(pod) || numbers.has(pod.node)) return [pod]
    if (isTerminating(pod)) return []
    nextSerial += 1
    return [{ deployment: pod.deployment, version: pod.version, first: nextSerial - 1, count: 1 }]
  })
  return { ...cluster, nodes, pods, nextSerial }
}

// 노드를 띄운다. 뜨는 시간이 0 이면 이 걸음에 이미 뜬 것이다
function startNodes(cluster: ClusterState, count: number, { method, startupTime }: NodeSettings, { steps, stepSeconds }: Clock, note: Note): ClusterState {
  const readyAt = steps + stepsFor(startupTime, stepSeconds)
  for (let node = cluster.nextNumber; node < cluster.nextNumber + count; node += 1) {
    note({ type: 'nodeLaunched', node, method })
    if (readyAt === steps) note({ type: 'nodeReady', node })
  }
  return addNodes(cluster, count, readyAt)
}

function addNodes(cluster: ClusterState, count: number, readyAt: number): ClusterState {
  if (count <= 0) return cluster
  const started = Array.from({ length: count }, (_, index) => ({ number: cluster.nextNumber + index, readyAt, emptySince: null }))
  return { ...cluster, nodes: [...cluster.nodes, ...started], nextNumber: cluster.nextNumber + count }
}

// 화면이 읽을 자리 없는 파드의 끝에 더한다. 바로 앞이 같은 Deployment 의 같은 버전이면 수로 합친다(번호는 화면이 모른다)
function withPending(pending: readonly PendingPods[], added: PendingPods): PendingPods[] {
  const last = pending.at(-1)
  if (last === undefined || last.deployment !== added.deployment || last.version !== added.version) return [...pending, added]
  return [...pending.slice(0, -1), { ...added, count: last.count + added.count }]
}

// 상태에서 화면이 읽을 클러스터의 모습을 꺼낸다. 앞의 것(previous)과 같으면 앞의 객체를 그대로 준다(화면이 다시 그리지 않게)
export function readCluster(
  state: ClusterState,
  { instanceType }: NodeSettings,
  requestsOf: RequestsOf,
  clock: Clock,
  previous: ClusterResult | null,
): ClusterResult {
  const { steps } = clock
  const placed = new Map<number, PlacedPod[]>(state.nodes.map(({ number }) => [number, []]))
  let pending: PendingPods[] = []
  for (const pod of state.pods) {
    if (isPlaced(pod)) placed.get(pod.node)?.push(pod)
    else pending = withPending(pending, { deployment: pod.deployment, version: pod.version, count: pod.count })
  }
  const nodes = state.nodes.map(({ number, readyAt }) => {
    const pods = placed.get(number) ?? []
    return {
      number,
      up: readyAt <= steps,
      upAt: timeOf(readyAt, clock),
      used: totalOf(pods, requestsOf),
      pods: pods
        .sort((a, b) => a.placedAt - b.placedAt)
        .map((pod): PodResult => ({ deployment: pod.deployment, version: pod.version, phase: phaseOf(pod, steps) })),
    }
  })
  const cluster: ClusterResult = { instanceType, nodes, pending }
  return previous !== null && isSameCluster(previous, cluster) ? previous : cluster
}

function phaseOf({ startedAt, readyAt, goneAt }: PlacedPod, steps: number): PodPhase {
  if (goneAt !== undefined) return 'terminating'
  if (readyAt <= steps) return 'running'
  return startedAt <= steps ? 'notReady' : 'starting'
}

// 클러스터의 모습에서 Deployment 하나의 파드 수
export function podsIn({ nodes, pending }: ClusterResult, deployment: string): Omit<PodReading, 'canGrow'> {
  const placed: Record<PodPhase, number> = { starting: 0, notReady: 0, running: 0, terminating: 0 }
  for (const { pods } of nodes) {
    for (const pod of pods) if (pod.deployment === deployment) placed[pod.phase] += 1
  }
  const { running, ...others } = placed
  return { count: running, ...others, unplaced: pendingIn(pending.filter((pods) => pods.deployment === deployment)) }
}

// 자리 없는 파드 묶음들의 파드 수
export function pendingIn(pending: readonly PendingPods[]): number {
  return pending.reduce((total, { count }) => total + count, 0)
}

// Deployment 하나의 파드 수와 늘어날 것이 남아 있는가. podMax 는 파드 최대이고, 자동 확장이 꺼져 있으면 null(늘어날 것이 없다)
// 놓일 곳이 생길 수 있는가는 클러스터로 본다(SPEC-012): 그 파드가 빈 노드 하나에 들어가고, 뜬 노드 가운데 들어갈 곳이 있거나 노드 수가 노드 최대보다 적다
// Terminating 인 파드는 곧 자리를 비우므로 없는 것으로 친다(SPEC-022 "보기"의 배지). 준비 전인 파드는 뜨는 중으로 친다
export function readPods(cluster: ClusterResult, deployment: string, requestsOf: RequestsOf, podMax: number | null, nodeMax: number): PodReading {
  const requests = requestsOf(deployment)
  const pods = podsIn(cluster, deployment)
  const { count, starting, notReady, unplaced } = pods
  const { nodes, instanceType } = cluster
  const emptyRoom = emptyRoomOf(instanceType)
  const canAddNode = nodes.length < nodeMax
  const hasRoom = () =>
    nodes.some(({ up, pods }) => {
      const staying = pods.filter(({ phase }) => phase !== 'terminating')
      return up && fits(roomAfter(emptyRoom, totalOf(staying, requestsOf), staying.length), requests)
    })
  const canGrow =
    podMax !== null &&
    (starting + notReady > 0 ||
      (fits(emptyRoom, requests) &&
        ((unplaced > 0 && nodes.some(({ up }) => !up)) ||
          ((unplaced > 0 || count < podMax) && (canAddNode || hasRoom()))))) // 노드를 부르기까지 · Terminating 이 끝나기까지 기다리는 동안도
  return { ...pods, canGrow }
}

function isSameCluster(a: ClusterResult, b: ClusterResult): boolean {
  return (
    a.instanceType === b.instanceType &&
    sameItems(a.pending, b.pending, (pods, other) => pods.deployment === other.deployment && pods.version === other.version && pods.count === other.count) &&
    sameItems(
      a.nodes,
      b.nodes,
      (node, other) =>
        node.number === other.number &&
        node.up === other.up &&
        node.upAt === other.upAt &&
        node.used.cpu === other.used.cpu &&
        node.used.memory === other.used.memory &&
        sameItems(node.pods, other.pods, (pod, otherPod) => pod.deployment === otherPod.deployment && pod.version === otherPod.version && pod.phase === otherPod.phase),
    )
  )
}

function sameItems<T>(a: readonly T[], b: readonly T[], isSame: (item: T, other: T) => boolean): boolean {
  return a.length === b.length && a.every((item, index) => isSame(item, b[index]))
}

// 뜬 노드마다의 남은 양, 번호가 낮은 것부터. 돌려준 것은 담으면서 고쳐도 된다
function upBinsOf({ nodes, pods }: ClusterState, instanceType: InstanceType, requestsOf: RequestsOf, steps: number): Bin[] {
  const bins = new Map(nodes.filter((node) => node.readyAt <= steps).map(({ number }) => [number, emptyBin(number, instanceType)]))
  for (const pod of pods) {
    const bin = isPlaced(pod) ? bins.get(pod.node) : undefined
    if (bin) bin.room = roomAfter(bin.room, requestsOf(pod.deployment), 1)
  }
  return [...bins.values()]
}

function emptyBin(node: number, instanceType: InstanceType): Bin {
  return { node, room: emptyRoomOf(instanceType) }
}

// 요청량의 합
function totalOf(pods: ReadonlyArray<{ readonly deployment: string }>, requestsOf: RequestsOf): PodRequests {
  let cpu = 0
  let memory = 0
  for (const { deployment } of pods) {
    const requests = requestsOf(deployment)
    cpu += requests.cpu
    memory += requests.memory
  }
  return { cpu, memory }
}

// 파드가 놓인 노드의 번호
function occupiedNodesOf({ pods }: ClusterState): Set<number> {
  return new Set(pods.filter(isPlaced).map(({ node }) => node))
}

// 번호들을 이어진 것끼리. 번호의 차례는 오름차순이 된다
function runsOf(serials: readonly number[]): PodRun[] {
  const runs: PodRun[] = []
  for (const serial of [...serials].sort((a, b) => a - b)) {
    const last = runs.at(-1)
    if (last !== undefined && last.first + last.count === serial) runs[runs.length - 1] = { first: last.first, count: last.count + 1 }
    else runs.push({ first: serial, count: 1 })
  }
  return runs
}

// 담은 곳(packPods 가 돌려준 노드의 번호, 같은 노드끼리 이웃한다)을 노드마다의 파드로. 파드의 번호는 first 부터 이어진다
function runsByNode(numbers: readonly number[], first: number): { readonly node: number; readonly run: PodRun }[] {
  const runs: { node: number; run: PodRun }[] = []
  numbers.forEach((node, index) => {
    const last = runs.at(-1)
    if (last?.node === node) last.run = { first: last.run.first, count: last.run.count + 1 }
    else runs.push({ node, run: { first: first + index, count: 1 } })
  })
  return runs
}

// 초를 걸음 수로(올림). 나누기의 아주 작은 오차로 정수를 살짝 넘어 한 걸음 더 세지 않게 1e-9 를 뺀다
export function stepsFor(seconds: number, stepSeconds: number): number {
  return Math.ceil(seconds / stepSeconds - 1e-9)
}
