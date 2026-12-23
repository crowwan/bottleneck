// 결과의 클러스터 → 클러스터 칸이 그릴 값 (SPEC-006 "클러스터 칸"). React 를 모르는 순수 함수.
// 어느 컴퓨트의 칸을 그리는지, 걸린 까닭, 요약 문장도 여기서 정한다
import type { Architecture, ComputeElement, ComputeSettings, NodeSettings, SimElement } from '../sim/architecture'
import { pendingIn, podsIn, type ClusterResult } from '../sim/cluster'
import { isDeployment } from '../sim/products'
import type { SimResult } from '../sim/step'
import { topologyOf } from '../sim/topology'
import { MAX_WAITING_PODS, type ClusterData, type ClusterPod, type PodState } from './clusterData'
import { CLUSTER_NAME, summaryOf } from './clusterText'

// 고른 요소가 Deployment(EKS)면 그것. 자동 확장을 꺼도 칸이 있다
export function pickedClusterOf(picked: SimElement | null): ComputeElement | null {
  return picked !== null && isDeployment(picked) ? picked : null
}

// 고르기가 없는 좁은 화면: 자동 확장을 켠 EKS 가운데 연결 방향 순서로 첫째
export function firstClusterOf(architecture: Architecture): ComputeElement | null {
  for (const element of topologyOf(architecture).order) {
    const found = pickedClusterOf(element)
    if (found?.settings.autoscale?.enabled) return found
  }
  return null
}

// current: 지금 아키텍처. stepped: 지금 결과를 낸 아키텍처(멈춘 동안 고친 것이 들어 있지 않다)
// nextCluster: current 로 한 걸음 가면 될 클러스터의 모습(고리의 getNextCluster)
export type ClusterArchitectures = { readonly current: Architecture; readonly stepped: Architecture; readonly nextCluster: () => ClusterResult | null }

// 칸이 알아야 하는 Deployment 하나
export type Workload = {
  readonly id: string
  readonly name: string
  readonly down: boolean // 무너짐인가
}

// 그릴 값을 만든다. 클러스터의 모습(cluster 객체)·걸린 까닭·고른 Deployment 와 그 무너짐·Deployment 들의 이름이 그대로면 앞의 객체를 그대로 준다.
// 걸린 까닭은 그 결과를 낸 아키텍처로 가른다: 멈춘 동안 바꾼 설정이 이어 가기 전에 "파드 최대"를 붙이거나 떼지 않게 한다. 이름은 바로 바뀐다(블록과 같다)
export function createClusterReader(): (element: ComputeElement, architectures: ClusterArchitectures, result: SimResult) => ClusterData | null {
  let last: { id: string; cluster: ClusterResult; workloads: readonly Workload[]; data: ClusterData } | null = null
  let next: { architecture: Architecture; result: SimResult; cluster: ClusterResult | null } | null = null
  // 다음 걸음의 모습은 부를 때마다 새로 계산하므로 아키텍처와 결과가 그대로면 앞의 것을 쓴다(값이 그대로인데 다시 그리지 않게)
  const nextClusterOf = ({ current, nextCluster }: ClusterArchitectures, result: SimResult) => {
    if (next?.architecture !== current || next.result !== result) next = { architecture: current, result, cluster: nextCluster() }
    return next.cluster
  }
  return (element, architectures, result) => {
    const { current, stepped } = architectures
    const { id } = element
    const values = result.elements.get(id)
    const before = stepped.elements.find((candidate) => candidate.id === id)
    // 결과에 아직 없으면(멈춘 동안 놓거나 되돌린 것, 제품을 EKS 로 바꾼 것) 다음 걸음의 모습: 다른 Deployment 의 파드는 그대로이고 이것만 처음 상태로 들어온다(SPEC-010)
    const inResult = before !== undefined && isDeployment(before) && values !== undefined && values.unplaced !== null
    const cluster = inResult ? result.cluster : nextClusterOf(architectures, result)
    if (cluster === null) return null

    const settings = inResult ? before.settings : element.settings
    const drawn = inResult ? stepped : current
    const cappedBy = cappedByOf(cluster, id, settings, drawn.cluster.nodes, values?.utilization ?? null)
    const workloads = workloadsOf(drawn, current, result)
    const same = last !== null && last.id === id && last.cluster === cluster && last.data.cappedBy === cappedBy && sameWorkloads(last.workloads, workloads, id)
    const data = last !== null && same ? last.data : clusterDataOf(cluster, workloads, id, cappedBy)
    last = { id, cluster, workloads, data }
    return data
  }
}

// 그리는 클러스터의 Deployment 들, 요소 목록의 차례. 이름은 멈춘 동안 바꿔도 바로 바뀐다. 멈춘 동안 지운 것은 앞의 이름이다
function workloadsOf(drawn: Architecture, current: Architecture, result: SimResult): Workload[] {
  const names = new Map(current.elements.map(({ id, name }) => [id, name]))
  return drawn.elements.filter(isDeployment).map(({ id, name }) => ({ id, name: names.get(id) ?? name, down: result.elements.get(id)?.status === 'down' }))
}

// 그릴 값이 같을 것인가. 고르지 않은 것의 무너짐은 칸에 보이지 않아 묻지 않는다
function sameWorkloads(before: readonly Workload[], after: readonly Workload[], picked: string): boolean {
  return before.length === after.length && before.every(({ id, name, down }, index) => id === after[index].id && name === after[index].name && (id !== picked || down === after[index].down))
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

// 더 늘 수 없어 걸린 까닭. 노드 최대는 클러스터의 것(어느 Deployment 의 파드라도 자리가 없으면), 파드 최대는 고른 Deployment 의 것이다
// 둘 다 걸렸으면 노드 최대: 파드 최대를 올려도 놓일 자리가 없다
export function cappedByOf(cluster: ClusterResult, id: string, { autoscale }: ComputeSettings, nodes: NodeSettings, utilization: number | null): ClusterData['cappedBy'] {
  if (cluster.pending.length > 0 && cluster.nodes.length >= nodes.max) return 'nodes'
  if (!autoscale?.enabled || utilization === null || utilization <= autoscale.targetUtilization) return null
  const { count, starting, unplaced } = podsIn(cluster, id)
  return count + starting + unplaced >= autoscale.max ? 'pods' : null
}
