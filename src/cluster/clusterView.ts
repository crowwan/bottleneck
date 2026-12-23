// 결과의 클러스터 → 클러스터 칸이 그릴 값 (SPEC-006 "클러스터 칸"). React 를 모르는 순수 함수.
// 어느 Deployment 를 골랐는지, 걸린 까닭, 요약 문장도 여기서 정한다
import type { Architecture, ComputeElement, ComputeSettings, NodeSettings, SimElement } from '../sim/architecture'
import { pendingIn, podsIn, type ClusterResult } from '../sim/cluster'
import { isDeployment } from '../sim/products'
import type { SimResult } from '../sim/step'
import { CLUSTER_NAME } from '../display/clusterHead'
import { createShownClusterReader, isNodeCapped, type ClusterArchitectures } from '../display/shownCluster'
import { MAX_WAITING_PODS, type ClusterData, type ClusterPod, type PodState } from './clusterData'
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
}

// 그릴 값을 만든다. picked 는 고른 Deployment, null 이면 클러스터를 고른 것이다.
// 클러스터의 모습(cluster 객체)·걸린 까닭·고른 것과 그 무너짐·Deployment 들의 이름이 그대로면 앞의 객체를 그대로 준다. 이름은 멈춘 동안에도 바로 바뀐다(블록과 같다)
export function createClusterReader(): (picked: ComputeElement | null, architectures: ClusterArchitectures, result: SimResult) => ClusterData | null {
  const readShown = createShownClusterReader()
  let last: { pickedId: string | null; cluster: ClusterResult; workloads: readonly Workload[]; data: ClusterData } | null = null
  return (picked, architectures, result) => {
    const pickedId = picked?.id ?? null
    const shown = readShown(pickedId, architectures, result)
    if (shown === null) return null

    const { cluster, drawn } = shown
    const { nodes } = drawn.cluster
    const deployment = drawn.elements.filter(isDeployment).find(({ id }) => id === pickedId)
    const cappedBy = deployment ? cappedByOf(cluster, deployment.id, deployment.settings, nodes, result.elements.get(deployment.id)?.utilization ?? null) : nodeCapOf(cluster, nodes)
    const workloads = workloadsOf(drawn, architectures.current, result)
    const same = last !== null && last.pickedId === pickedId && last.cluster === cluster && last.data.cappedBy === cappedBy && sameWorkloads(last.workloads, workloads, pickedId)
    const data = last !== null && same ? last.data : clusterDataOf(cluster, workloads, pickedId, cappedBy)
    last = { pickedId, cluster, workloads, data }
    return data
  }
}

// 그리는 클러스터의 Deployment 들, 요소 목록의 차례. 이름은 멈춘 동안 바꿔도 바로 바뀐다. 멈춘 동안 지운 것은 앞의 이름이다
function workloadsOf(drawn: Architecture, current: Architecture, result: SimResult): Workload[] {
  const names = new Map(current.elements.map(({ id, name }) => [id, name]))
  return drawn.elements.filter(isDeployment).map(({ id, name }) => ({ id, name: names.get(id) ?? name, down: result.elements.get(id)?.status === 'down' }))
}

// 그릴 값이 같을 것인가. Deployment 를 골랐으면 고르지 않은 것의 무너짐은 칸에 보이지 않아 묻지 않는다
function sameWorkloads(before: readonly Workload[], after: readonly Workload[], picked: string | null): boolean {
  return before.length === after.length && before.every(({ id, name, down }, index) => id === after[index].id && name === after[index].name && ((picked !== null && id !== picked) || down === after[index].down))
}

// picked: 고른 Deployment 의 id. 그 파드만 진하고 나머지는 옅다(머리의 파드 수도 그것의 것). null(클러스터를 고름)이면 모두 진하다.
// 노드 수·자리 없는 묶음·요약 문장은 늘 클러스터의 것이다(SPEC-010)
export function clusterDataOf(cluster: ClusterResult, workloads: readonly Workload[], picked: string | null, cappedBy: ClusterData['cappedBy']): ClusterData {
  const { podsPerNode, nodes, pending } = cluster
  const readyNodes = nodes.filter(({ up }) => up).length
  const counts = workloads.map(({ id, name }) => {
    const { count, starting, unplaced } = podsIn(cluster, id)
    return { id, name, running: count, starting, waiting: unplaced }
  })
  const shown = counts.filter(({ id }) => picked === null || id === picked)
  const podsOf = new Map(workloads.map((workload) => [workload.id, podsByState(workload, picked !== null && workload.id !== picked)]))
  const podOf = (deployment: string, state: PodState): ClusterPod | null => podsOf.get(deployment)?.[state] ?? null
  return {
    name: picked === null ? CLUSTER_NAME : (shown[0]?.name ?? ''),
    running: shown.reduce((total, { running }) => total + running, 0),
    readyNodes,
    cappedBy,
    nodes: nodes.map(({ number, up, pods }) => ({
      number,
      ready: up,
      slots: Array.from({ length: podsPerNode }, (_, seat) => (seat < pods.length ? podOf(pods[seat].deployment, pods[seat].phase) : null)),
    })),
    waiting: pendingIn(pending),
    waitingPods: firstPending(pending, MAX_WAITING_PODS).flatMap((deployment) => podOf(deployment, 'waiting') ?? []),
    hasOthers: counts.length > shown.length,
    summary: summaryOf({ readyNodes, startingNodes: nodes.length - readyNodes, workloads: counts, cappedBy }),
  }
}

// Deployment 하나의 파드 칸 셋. 칸마다 새로 만들지 않고 이것을 나눠 쓴다
function podsByState({ name, down }: Workload, other: boolean): Record<PodState, ClusterPod> {
  const pod = (state: PodState): ClusterPod => ({ workload: name, state, other, down: state === 'running' && down && !other })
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

// 클러스터를 골랐을 때의 걸린 까닭. 파드 최대는 Deployment 의 것이라 없다
function nodeCapOf(cluster: ClusterResult, nodes: NodeSettings): ClusterData['cappedBy'] {
  return isNodeCapped(cluster, nodes) ? 'nodes' : null
}

// Deployment 를 골랐을 때의 걸린 까닭. 노드 최대는 클러스터의 것(어느 Deployment 의 파드라도 자리가 없으면), 파드 최대는 고른 Deployment 의 것이다
// 둘 다 걸렸으면 노드 최대: 파드 최대를 올려도 놓일 자리가 없다
export function cappedByOf(cluster: ClusterResult, id: string, { autoscale }: ComputeSettings, nodes: NodeSettings, utilization: number | null): ClusterData['cappedBy'] {
  if (isNodeCapped(cluster, nodes)) return 'nodes'
  if (!autoscale?.enabled || utilization === null || utilization <= autoscale.targetUtilization) return null
  const { count, starting, unplaced } = podsIn(cluster, id)
  return count + starting + unplaced >= autoscale.max ? 'pods' : null
}

// 클러스터를 고른 패널의 파드 수: 모든 Deployment 의 Running 인 파드(클러스터를 고른 칸의 머리와 같은 수). Deployment 가 없으면 0
export function createRunningPodsReader(): (architectures: ClusterArchitectures, result: SimResult) => number {
  const readShown = createShownClusterReader()
  return (architectures, result) => {
    const nodes = readShown(null, architectures, result)?.cluster.nodes ?? []
    return nodes.reduce((total, { pods }) => total + pods.filter(({ phase }) => phase === 'running').length, 0)
  }
}
