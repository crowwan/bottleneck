// 결과의 클러스터 → 클러스터 칸이 그릴 값 (SPEC-006 "클러스터 칸"). React 를 모르는 순수 함수.
// 어느 컴퓨트의 칸을 그리는지, 걸린 까닭, 요약 문장도 여기서 정한다
import { formatWhole } from '../display/tipFormat'
import type { Architecture, ComputeElement, ComputeSettings, NodeSettings, SimElement } from '../sim/architecture'
import { pendingIn, podsIn, type ClusterResult } from '../sim/cluster'
import { isDeployment } from '../sim/products'
import type { SimResult } from '../sim/step'
import { topologyOf } from '../sim/topology'
import { CAP_LABELS, type ClusterData, type PodSlot } from './clusterData'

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

// 그릴 값을 만든다. 클러스터의 모습(cluster 객체)·걸린 까닭·무너짐·고른 Deployment 와 그 이름이 그대로면 앞의 객체를 그대로 준다.
// 걸린 까닭은 그 결과를 낸 아키텍처로 가른다: 멈춘 동안 바꾼 설정이 이어 가기 전에 "파드 최대"를 붙이거나 떼지 않게 한다. 이름은 바로 바뀐다(블록과 같다)
export function createClusterReader(): (element: ComputeElement, architectures: ClusterArchitectures, result: SimResult) => ClusterData | null {
  let last: { id: string; cluster: ClusterResult; data: ClusterData } | null = null
  let next: { architecture: Architecture; result: SimResult; cluster: ClusterResult | null } | null = null
  // 다음 걸음의 모습은 부를 때마다 새로 계산하므로 아키텍처와 결과가 그대로면 앞의 것을 쓴다(값이 그대로인데 다시 그리지 않게)
  const nextClusterOf = ({ current, nextCluster }: ClusterArchitectures, result: SimResult) => {
    if (next?.architecture !== current || next.result !== result) next = { architecture: current, result, cluster: nextCluster() }
    return next.cluster
  }
  return (element, architectures, result) => {
    const { current, stepped } = architectures
    const { id, name } = element
    const values = result.elements.get(id)
    const before = stepped.elements.find((candidate) => candidate.id === id)
    // 결과에 아직 없으면(멈춘 동안 놓거나 되돌린 것, 제품을 EKS 로 바꾼 것) 다음 걸음의 모습: 다른 Deployment 의 파드는 그대로이고 이것만 처음 상태로 들어온다(SPEC-010)
    const inResult = before !== undefined && isDeployment(before) && values !== undefined && values.unplaced !== null
    const cluster = inResult ? result.cluster : nextClusterOf(architectures, result)
    if (cluster === null) return null

    const settings = inResult ? before.settings : element.settings
    const { nodes } = (inResult ? stepped : current).cluster
    const cappedBy = cappedByOf(cluster, id, settings, nodes, values?.utilization ?? null)
    const down = values?.status === 'down'
    const same = last !== null && last.id === id && last.cluster === cluster && last.data.name === name && last.data.cappedBy === cappedBy && last.data.down === down
    const data = last !== null && same ? last.data : clusterDataOf({ id, name }, cluster, cappedBy, down)
    last = { id, cluster, data }
    return data
  }
}

// 칸과 노드 수는 클러스터의 것, 머리의 파드 수와 요약의 파드 수는 고른 Deployment 의 것이다(SPEC-010)
export function clusterDataOf({ id, name }: Pick<ComputeElement, 'id' | 'name'>, cluster: ClusterResult, cappedBy: ClusterData['cappedBy'], down: boolean): ClusterData {
  const { podsPerNode, nodes, pending } = cluster
  const readyNodes = nodes.filter(({ up }) => up).length
  const { count, starting, unplaced } = podsIn(cluster, id)
  const nodeText = countsText([['', readyNodes], ['뜨는 중 ', nodes.length - readyNodes]])
  const podText = countsText([['도는 중 ', count], ['뜨는 중 ', starting], ['자리 없음 ', unplaced]])
  const capText = cappedBy === null ? '' : `. ${CAP_LABELS[cappedBy]}`
  return {
    name,
    running: count,
    readyNodes,
    cappedBy,
    nodes: nodes.map(({ number, up, pods }) => ({
      number,
      ready: up,
      slots: Array.from({ length: podsPerNode }, (_, seat): PodSlot => pods[seat]?.phase ?? 'empty'),
    })),
    waiting: pendingIn(pending),
    down,
    summary: `${name} 클러스터. 노드 ${nodeText}. 파드 ${podText}${capText}`,
  }
}

// 더 늘 수 없어 걸린 까닭. 노드 최대는 클러스터의 것(어느 Deployment 의 파드라도 자리가 없으면), 파드 최대는 고른 Deployment 의 것이다
// 둘 다 걸렸으면 노드 최대: 파드 최대를 올려도 놓일 자리가 없다
export function cappedByOf(cluster: ClusterResult, id: string, { autoscale }: ComputeSettings, nodes: NodeSettings, utilization: number | null): ClusterData['cappedBy'] {
  if (cluster.pending.length > 0 && cluster.nodes.length >= nodes.max) return 'nodes'
  if (!autoscale?.enabled || utilization === null || utilization <= autoscale.targetUtilization) return null
  const { count, starting, unplaced } = podsIn(cluster, id)
  return count + starting + unplaced >= autoscale.max ? 'pods' : null
}

// "도는 중 4, 뜨는 중 2". 첫째 말고는 0 인 것을 뺀다
function countsText(counts: ReadonlyArray<readonly [label: string, count: number]>): string {
  return counts
    .filter(([, count], index) => index === 0 || count > 0)
    .map(([label, count]) => `${label}${formatWhole(count)}`)
    .join(', ')
}
