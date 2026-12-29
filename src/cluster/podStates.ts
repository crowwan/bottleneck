// 이 문서의 파드에 있을 수 있는 상태(SPEC-022 "보기"). 범례가 이것을 차례대로 그리고, "Running"의 말도 이것으로 정한다. React 를 모르는 순수 함수
import { createShownClusterReader, type ClusterArchitectures } from '../display/shownCluster'
import type { Architecture } from '../sim/architecture'
import type { ClusterResult, PodPhase } from '../sim/cluster'
import { deploymentsIn, isDeployment } from '../sim/products'
import type { SimResult } from '../sim/step'
import type { PodState } from './clusterData'

// 준비 확인도 끝나는 시간도 없는 문서(판 9 까지의 문서가 그렇다)의 것. 말과 차례가 앞 버전과 같다
export const PLAIN_STATES: readonly PodState[] = ['running', 'starting', 'waiting']
// 나머지는 파드가 거치는 차례다
const WITH_READINESS: readonly PodState[] = ['waiting', 'starting', 'notReady', 'running']
const WITH_TERMINATION: readonly PodState[] = ['waiting', 'starting', 'running', 'terminating']
export const ALL_STATES: readonly PodState[] = ['waiting', 'starting', 'notReady', 'running', 'terminating']

// 값이 0초로 바뀌어도 앞의 값으로 준비 중이거나 끝나는 중인 파드가 남아 있는 동안은 그 상태가 있다. 늘 위의 넷 가운데 하나라 === 로 견줄 수 있다
export function podStatesOf(architecture: Architecture, cluster: ClusterResult): readonly PodState[] {
  const settings = architecture.elements.filter(isDeployment).map((deployment) => deployment.settings.autoscale)
  const has = (phase: PodPhase): boolean => cluster.nodes.some(({ pods }) => pods.some((pod) => pod.phase === phase))
  const readiness = settings.some((lifecycle) => lifecycle !== null && lifecycle.readyTime > 0) || has('notReady')
  const termination = settings.some((lifecycle) => lifecycle !== null && lifecycle.terminationTime > 0) || has('terminating')
  if (readiness) return termination ? ALL_STATES : WITH_READINESS
  return termination ? WITH_TERMINATION : PLAIN_STATES
}

// 안쪽 화면의 범례가 읽는다. 리전에 클러스터가 없으면 앞 버전의 것이다
export function createPodStatesReader(): (architectures: ClusterArchitectures, result: SimResult) => readonly PodState[] {
  const readShown = createShownClusterReader()
  return (architectures, result) => {
    const shown = readShown(null, architectures, result)
    return shown === null ? PLAIN_STATES : podStatesOf(architectures.current, shown.cluster)
  }
}

// 그 리전의 클러스터에 진행 중인 배포가 있는가(SPEC-024). 안쪽 화면의 범례가 읽는다: 클러스터 칸의 것(ClusterData.rolling)과 같다
export function createRollingReader(): (architectures: ClusterArchitectures, result: SimResult) => boolean {
  const readShown = createShownClusterReader()
  return (architectures, result) => {
    const shown = readShown(null, architectures, result)
    return shown !== null && deploymentsIn(shown.drawn, shown.region.id).some(({ id }) => newVersionIn(shown.result, id) !== null)
  }
}

// 진행 중인 배포의 새 버전. 배포 중이 아니면 null
export function newVersionIn({ elements }: SimResult, deployment: string): number | null {
  const rollout = elements.get(deployment)?.rollout
  return rollout?.state === 'running' ? rollout.version : null
}
