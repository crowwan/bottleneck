// 결과의 클러스터 → 캔버스 틀의 머리 (SPEC-010 "캔버스의 틀"). React 를 모르는 순수 함수. 클러스터의 이름과 머리의 글자가 여기 있다
import type { Architecture, NodeSettings } from '../sim/architecture'
import { initialAutoscale } from '../sim/autoscale'
import type { ClusterResult } from '../sim/cluster'
import { isDeployment } from '../sim/products'
import { STEP_SECONDS, type SimResult } from '../sim/step'
import { formatCount } from './format'

export const CLUSTER_NAME = 'EKS 클러스터'
export const NODE_CAP_LABEL = '노드 최대'

export type ClusterHead = {
  readonly up: number // 뜬 노드
  readonly starting: number // 뜨는 중인 노드
  readonly capped: boolean // 자리 없는 파드가 있는데 노드 수가 노드 최대다(클러스터 칸의 "노드 최대"와 같은 규칙)
}

export function clusterHeadOf({ nodes, pending }: ClusterResult, { max }: NodeSettings): ClusterHead {
  const up = nodes.filter((node) => node.up).length
  return { up, starting: nodes.length - up, capped: pending.length > 0 && nodes.length >= max }
}

// 보이는 글자: "노드 3" 과 "+1"
export function nodeCountText(up: number): string {
  return `노드 ${formatCount(up)}`
}

export function startingText(starting: number): string {
  return `+${formatCount(starting)}`
}

// 단추의 이름. "+1" 은 읽으면 뜻이 없어 "뜨는 중 1" 로. 고른 것은 요소 블록처럼 이름 끝에
export function clusterHeadLabel({ up, starting, capped }: ClusterHead, selected: boolean): string {
  return [
    CLUSTER_NAME,
    nodeCountText(up),
    ...(starting > 0 ? [`뜨는 중 ${formatCount(starting)}`] : []),
    ...(capped ? [NODE_CAP_LABEL] : []),
    ...(selected ? ['고름'] : []),
  ].join(', ')
}

// current: 지금 아키텍처. stepped: 지금 결과를 낸 아키텍처(멈춘 동안 고친 것이 들어 있지 않다)
export type HeadArchitectures = { readonly current: Architecture; readonly stepped: Architecture }

// 머리의 값을 읽는다. Deployment 가 없으면 null, 수가 그대로면 앞의 객체를 그대로 준다(걸음마다 다시 그리지 않게).
// 지금 있는 Deployment 가 모두 결과에 아직 없으면(멈춘 동안 놓거나 제품을 바꾼 것) 다음 걸음이 시작할 처음 상태로 본다(클러스터 칸과 같다)
export function createClusterHeadReader(): (architectures: HeadArchitectures, result: SimResult) => ClusterHead | null {
  let last: ClusterHead | null = null
  let initial: { architecture: Architecture; cluster: ClusterResult | null } | null = null
  const initialClusterOf = (architecture: Architecture): ClusterResult | null => {
    if (initial?.architecture !== architecture) {
      initial = { architecture, cluster: initialAutoscale(architecture, { steps: 0, stepSeconds: STEP_SECONDS })?.result ?? null }
    }
    return initial.cluster
  }
  return ({ current, stepped }, result) => {
    const deployments = current.elements.filter(isDeployment)
    if (deployments.length === 0) return null
    const inResult = result.cluster !== null && deployments.some(({ id }) => typeof result.elements.get(id)?.unplaced === 'number')
    const cluster = inResult ? result.cluster : initialClusterOf(current)
    if (cluster === null) return null

    const next = clusterHeadOf(cluster, (inResult ? stepped : current).cluster.nodes)
    if (last === null || last.up !== next.up || last.starting !== next.starting || last.capped !== next.capped) last = next
    return last
  }
}
