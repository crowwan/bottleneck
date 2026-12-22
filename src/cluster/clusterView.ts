// 결과의 클러스터 → 클러스터 칸이 그릴 값 (SPEC-006 "클러스터 칸"). React 를 모르는 순수 함수.
// 어느 컴퓨트의 칸을 그리는지, 걸린 까닭, 요약 문장도 여기서 정한다
import { formatWhole } from '../display/tipFormat'
import type { Architecture, ComputeSettings, SimElement } from '../sim/architecture'
import { initialAutoscale } from '../sim/autoscale'
import type { ClusterResult, PodPhase } from '../sim/cluster'
import { STEP_SECONDS, type ElementResult, type SimResult } from '../sim/step'
import { topologyOf } from '../sim/topology'
import { CAP_LABELS, type ClusterData, type PodSlot } from './clusterData'

export type ClusterElement = Extract<SimElement, { readonly kind: 'compute' }>

// 고른 요소가 노드가 있는 컴퓨트(EKS)면 그것. 자동 확장을 꺼도 칸이 있다
export function pickedClusterOf(picked: SimElement | null): ClusterElement | null {
  return picked?.kind === 'compute' && picked.settings.nodes !== null ? picked : null
}

// 고르기가 없는 좁은 화면: 자동 확장을 켠 EKS 가운데 연결 방향 순서로 첫째
export function firstClusterOf(architecture: Architecture): ClusterElement | null {
  for (const element of topologyOf(architecture).order) {
    const found = pickedClusterOf(element)
    if (found?.settings.autoscale?.enabled) return found
  }
  return null
}

// 그릴 값을 만든다. 클러스터의 모습(cluster 객체)·걸린 까닭·무너짐·이름이 그대로면 앞의 객체를 그대로 준다.
// stepped 는 그 결과를 낸 아키텍처: 멈춘 동안 바꾼 설정이 이어 가기 전에 "파드 최대"를 붙이거나 떼지 않게 한다. 이름은 바로 바뀐다(블록과 같다)
export function createClusterReader(): (element: ClusterElement, stepped: Architecture, result: SimResult) => ClusterData | null {
  let last: { element: ClusterElement; result: ElementResult | undefined; cluster: ClusterResult; data: ClusterData } | null = null
  return (element, stepped, { elements }) => {
    const result = elements.get(element.id)
    if (last !== null && last.element === element && last.result === result) return last.data

    // 결과에 아직 없으면(멈춘 동안 놓거나 되돌린 것, 제품을 EKS 로 바꾼 것) 다음 걸음이 시작할 처음 상태
    const cluster = result?.cluster ?? initialAutoscale(element, { steps: 0, stepSeconds: STEP_SECONDS })?.reading.cluster
    if (cluster === undefined) return null
    const before = result?.cluster ? stepped.elements.find(({ id }) => id === element.id) : undefined
    const settings = before?.kind === 'compute' ? before.settings : element.settings
    const cappedBy = cappedByOf(cluster, settings, result?.utilization ?? null)
    const down = result?.status === 'down'

    const same = last !== null && last.cluster === cluster && last.data.name === element.name && last.data.cappedBy === cappedBy && last.data.down === down
    const data = last !== null && same ? last.data : clusterDataOf(element.name, cluster, cappedBy, down)
    last = { element, result, cluster, data }
    return data
  }
}

export function clusterDataOf(name: string, cluster: ClusterResult, cappedBy: ClusterData['cappedBy'], down: boolean): ClusterData {
  const { unplaced, podsPerNode, nodes } = cluster
  const readyNodes = nodes.filter(({ up }) => up).length
  const running = countPods(cluster, 'running')
  const nodeText = countsText([['', readyNodes], ['뜨는 중 ', nodes.length - readyNodes]])
  const podText = countsText([['도는 중 ', running], ['뜨는 중 ', countPods(cluster, 'starting')], ['자리 없음 ', unplaced]])
  const capText = cappedBy === null ? '' : `. ${CAP_LABELS[cappedBy]}`
  return {
    name,
    running,
    readyNodes,
    cappedBy,
    nodes: nodes.map(({ number, up, pods }) => ({
      number,
      ready: up,
      slots: Array.from({ length: podsPerNode }, (_, seat): PodSlot => pods[seat] ?? 'empty'),
    })),
    waiting: unplaced,
    down,
    summary: `${name} 클러스터. 노드 ${nodeText}. 파드 ${podText}${capText}`,
  }
}

// 더 늘 수 없어 걸린 까닭. 둘 다 걸렸으면 노드 최대: 파드 최대를 올려도 놓일 자리가 없다
export function cappedByOf(cluster: ClusterResult, { autoscale, nodes }: ComputeSettings, utilization: number | null): ClusterData['cappedBy'] {
  if (nodes !== null && cluster.unplaced > 0 && cluster.nodes.length >= nodes.max) return 'nodes'
  if (!autoscale?.enabled || utilization === null || utilization <= autoscale.targetUtilization) return null
  const pods = countPods(cluster, 'running') + countPods(cluster, 'starting') + cluster.unplaced
  return pods >= autoscale.max ? 'pods' : null
}

function countPods({ nodes }: ClusterResult, phase: PodPhase): number {
  return nodes.reduce((total, { pods }) => total + pods.filter((pod) => pod === phase).length, 0)
}

// "도는 중 4, 뜨는 중 2". 첫째 말고는 0 인 것을 뺀다
function countsText(counts: ReadonlyArray<readonly [label: string, count: number]>): string {
  return counts
    .filter(([, count], index) => index === 0 || count > 0)
    .map(([label, count]) => `${label}${formatWhole(count)}`)
    .join(', ')
}
