// 결과의 클러스터 → 클러스터 칸이 그릴 값 (SPEC-006·SPEC-012 "클러스터 칸"). React 를 모르는 순수 함수.
// 어느 Deployment 를 골랐는지, 걸린 까닭, 요약 문장도 여기서 정한다
import type { Architecture, ComputeElement, PodRequests, RegionCode, SimElement } from '../sim/architecture'
import { pendingIn, podsIn, type ClusterResult, type PodPhase } from '../sim/cluster'
import { INSTANCES } from '../sim/instances'
import { regionLabelOf } from '../display/regionNames'
import { deploymentsIn, isDeployment } from '../sim/products'
import type { SimResult } from '../sim/step'
import { clusterNameOf } from '../display/clusterHead'
import { getLanguage, type Language } from '../language/language'
import { createShownClusterReader, isNodeCapped, oversizedIn, type ClusterArchitectures, type ShownCluster } from '../display/shownCluster'
import { MAX_WAITING_PODS, type CappedBy, type ClusterData, type ClusterPod, type PodState } from './clusterData'
import { summaryOf } from './clusterText'

// 고른 요소가 Deployment(EKS)면 그것. 자동 확장을 꺼도 칸이 있다
export function pickedClusterOf(picked: SimElement | null): ComputeElement | null {
  return picked !== null && isDeployment(picked) ? picked : null
}

// 칸이 알아야 하는 Deployment 하나
export type Workload = {
  readonly id: string
  readonly name: string
  readonly down: boolean // 무너짐인가
  readonly requests: PodRequests
}

// 그릴 값을 만든다. picked 는 고른 Deployment, null 이면 클러스터를 고른 것이다.
// 클러스터의 이름과 모습(cluster 객체)·걸린 까닭·고른 것과 그 무너짐·Deployment 들의 이름이 그대로면 앞의 객체를 그대로 준다. 이름은 멈춘 동안에도 바로 바뀐다(블록과 같다)
export function createClusterReader(): (picked: ComputeElement | null, architectures: ClusterArchitectures, result: SimResult) => ClusterData | null {
  const readShown = createShownClusterReader()
  let last: { language: Language; name: string; pickedId: string | null; cluster: ClusterResult; workloads: readonly Workload[]; data: ClusterData } | null = null
  return (picked, architectures, result) => {
    const pickedId = picked?.id ?? null
    const shown = readShown(pickedId, architectures, result)
    if (shown === null) return null

    const { cluster, region, drawn } = shown
    const deployment = deploymentsIn(drawn, region.id).find(({ id }) => id === pickedId)
    const cappedBy = cappedByOf(shown, deployment, (deployment && result.elements.get(deployment.id)?.utilization) ?? null)
    const workloads = workloadsOf(shown, architectures.current, result)
    const name = clusterNameOf(regionLabelOf(architectures.current, region.id))
    const language = getLanguage() // 요약 문장과 이름의 글자가 든다
    const same = last !== null && last.language === language && last.name === name && last.pickedId === pickedId && last.cluster === cluster && last.data.cappedBy === cappedBy && last.data.regionCode === region.code && sameWorkloads(last.workloads, workloads, pickedId)
    const data = last !== null && same ? last.data : clusterDataOf(cluster, workloads, pickedId, cappedBy, region.code, name)
    last = { language, name, pickedId, cluster, workloads, data }
    return data
  }
}

// 그리는 클러스터의 Deployment 들, 요소 목록의 차례. 이름은 멈춘 동안 바꿔도 바로 바뀐다. 멈춘 동안 지운 것은 앞의 이름이다
function workloadsOf({ drawn, region }: ShownCluster, current: Architecture, result: SimResult): Workload[] {
  const names = new Map(current.elements.map(({ id, name }) => [id, name]))
  return deploymentsIn(drawn, region.id).map(({ id, name, settings: { requests } }) => ({ id, name: names.get(id) ?? name, down: result.elements.get(id)?.status === 'down', requests }))
}

// 그릴 값이 같을 것인가. 모두 자리가 없는 Deployment 는 요청량을 바꿔도 클러스터의 모습이 그대로라 요청량도 묻는다. Deployment 를 골랐으면 고르지 않은 것의 무너짐은 칸에 보이지 않아 묻지 않는다
function sameWorkloads(before: readonly Workload[], after: readonly Workload[], picked: string | null): boolean {
  return before.length === after.length && before.every(({ id, name, down, requests }, index) => id === after[index].id && name === after[index].name && requests === after[index].requests && ((picked !== null && id !== picked) || down === after[index].down))
}

// picked: 고른 Deployment 의 id. 그 파드만 진하고 나머지는 옅다(머리의 파드 수도 그것의 것). null(클러스터를 고름)이면 모두 진하다.
// 노드 수·자리 없는 묶음·요약 문장은 늘 클러스터의 것이다(SPEC-010)
export function clusterDataOf(cluster: ClusterResult, workloads: readonly Workload[], picked: string | null, cappedBy: CappedBy | null, regionCode: RegionCode, name = clusterNameOf(null)): ClusterData {
  const { instanceType, nodes, pending } = cluster
  const { allocatable } = INSTANCES[instanceType]
  const ready = nodes.filter(({ up }) => up)
  const readyNodes = ready.length
  const usage = { used: sumOf(ready.map(({ used }) => used)), allocatable: { cpu: allocatable.cpu * readyNodes, memory: allocatable.memory * readyNodes } }
  const counts = workloads.map(({ id, name }) => {
    const { count, starting, notReady, unplaced } = podsIn(cluster, id)
    return { id, name, running: count, starting: starting + notReady, waiting: unplaced }
  })
  const shown = counts.filter(({ id }) => picked === null || id === picked)
  const podsOf = new Map(workloads.map((workload) => [workload.id, podsByState(workload, picked !== null && workload.id !== picked)]))
  const podOf = (deployment: string, state: PodState): ClusterPod | [] => podsOf.get(deployment)?.[state] ?? [] // 없으면 flatMap 이 뺀다
  return {
    name: picked === null ? name : (shown[0]?.name ?? ''),
    running: shown.reduce((total, { running }) => total + running, 0),
    readyNodes,
    usage,
    cappedBy,
    regionCode,
    instanceType,
    nodes: nodes.map(({ number, up, used, pods }) => ({
      number,
      ready: up,
      usage: { used, allocatable },
      pods: pods.flatMap(({ deployment, phase }) => (phase === 'terminating' ? [] : podOf(deployment, SHOWN_AS[phase]))),
    })),
    waiting: pendingIn(pending),
    waitingPods: firstPending(pending, MAX_WAITING_PODS).flatMap((deployment) => podOf(deployment, 'waiting')),
    deployments: workloads.map(({ id }) => id),
    workloads: counts,
    hasOthers: counts.length > shown.length,
    summary: summaryOf({ name, readyNodes, startingNodes: nodes.length - readyNodes, usage, workloads: counts, cappedBy }),
  }
}

// 새 상태의 모양은 #408 이 그린다. 그때까지 준비 전인 파드는 뜨는 중으로 보이고 Terminating 은 그리지 않는다(노드의 막대는 그 요청량을 찬 것으로 센다)
const SHOWN_AS: Readonly<Record<Exclude<PodPhase, 'terminating'>, PodState>> = { starting: 'starting', notReady: 'starting', running: 'running' }

function sumOf(amounts: readonly PodRequests[]): PodRequests {
  return amounts.reduce((total, { cpu, memory }) => ({ cpu: total.cpu + cpu, memory: total.memory + memory }), { cpu: 0, memory: 0 })
}

// Deployment 하나의 파드 칸 셋. 칸마다 새로 만들지 않고 이것을 나눠 쓴다
function podsByState({ id, name, down, requests }: Workload, other: boolean): Record<PodState, ClusterPod> {
  const pod = (state: PodState): ClusterPod => ({ deployment: id, workload: name, state, other, down: state === 'running' && down && !other, requests })
  return { running: pod('running'), starting: pod('starting'), waiting: pod('waiting') }
}

// 자리 없는 파드 가운데 앞의 max 개가 어느 Deployment 의 것인가, 만든 차례. 수가 100만이어도 max 개만 만든다
function firstPending(pending: ClusterResult['pending'], max: number): string[] {
  const deployments: string[] = []
  for (const { deployment, count } of pending) {
    const room = max - deployments.length
    if (room === 0) break
    deployments.push(...Array.from({ length: Math.min(count, room) }, () => deployment))
  }
  return deployments
}

// 걸린 까닭. picked 는 고른 Deployment, utilization 은 그 사용률. picked 가 없으면(클러스터를 고름) 파드 최대는 보지 않는다(Deployment 의 것이다)
// 여럿이면 풀어도 다른 것에 다시 걸리는 것을 뒤로: 노드보다 큰 파드는 노드 최대를 올려도, 자리가 없는 파드는 파드 최대를 올려도 놓이지 않는다
export function cappedByOf(shown: ShownCluster, picked: ComputeElement | undefined, utilization: number | null): CappedBy | null {
  const oversized = oversizedIn(shown)
  if (picked ? oversized.has(picked.id) : oversized.size > 0) return 'oversized'
  if (isNodeCapped(shown)) return 'nodes'
  return picked && utilization !== null && isPodCapped(shown.cluster, picked, utilization) ? 'pods' : null
}

// 고른 Deployment 의 파드 수(replicas)가 파드 최대인데 사용률이 기준을 넘는가
function isPodCapped(cluster: ClusterResult, { id, settings: { autoscale } }: ComputeElement, utilization: number): boolean {
  if (!autoscale?.enabled || utilization <= autoscale.targetUtilization) return false
  const { count, starting, notReady, unplaced } = podsIn(cluster, id)
  return count + starting + notReady + unplaced >= autoscale.max
}

// 클러스터를 고른 패널의 파드 수: 모든 Deployment 의 Running 인 파드(클러스터를 고른 칸의 머리와 같은 수). Deployment 가 없으면 0
export function createRunningPodsReader(): (architectures: ClusterArchitectures, result: SimResult) => number {
  const readShown = createShownClusterReader()
  return (architectures, result) => {
    const nodes = readShown(null, architectures, result)?.cluster.nodes ?? []
    return nodes.reduce((total, { pods }) => total + pods.filter(({ phase }) => phase === 'running').length, 0)
  }
}
