// 결과의 클러스터 → 안쪽 화면이 그릴 값(SPEC-017 "안쪽 화면"). 순수 함수.
// 클러스터의 모습 · 고른 것 · 이름표는 클러스터 칸의 값 그대로이고, 안쪽에만 있는 사용률과 기다리는 까닭을 더한다
import type { CappedBy, ClusterData } from '../cluster/clusterData'
import { cappedByOf, createClusterReader } from '../cluster/clusterView'
import { createShownClusterReader, type ClusterArchitectures, type ShownCluster } from '../display/shownCluster'
import type { ComputeElement } from '../sim/architecture'
import type { SimResult } from '../sim/step'

// 자리 없는 파드가 기다리는 까닭: 노드 최대 / 빈 노드에도 들어가지 않음 / 새 노드가 뜨기를 기다림
export type WaitingFor = Exclude<CappedBy, 'pods'> | 'starting'

export type InsideData = {
  readonly cluster: ClusterData
  readonly utilizations: ReadonlyMap<string, number> // Deployment 의 id → 사용률(1 이 100%). 넘칠 수 있다
  readonly waitingFor: WaitingFor | null // 자리 없는 파드가 없으면 null
}

// 그릴 값을 읽는다. picked 는 고른 Deployment, null 이면 클러스터를 고른 것이다. Deployment 가 하나도 없으면 null.
// 바뀐 것이 없으면 앞의 객체를 그대로 준다. 사용률만 바뀌면 cluster 는 앞의 것 그대로라 그림을 다시 그리지 않는다
export function createInsideReader(): (picked: ComputeElement | null, architectures: ClusterArchitectures, result: SimResult) => InsideData | null {
  const readCluster = createClusterReader()
  const readShown = createShownClusterReader()
  let last: InsideData | null = null
  return (picked, architectures, result) => {
    const cluster = readCluster(picked, architectures, result)
    const shown = readShown(picked?.id ?? null, architectures, result)
    if (cluster === null || shown === null) return null

    const utilizations = new Map(cluster.deployments.map((id) => [id, result.elements.get(id)?.utilization ?? 0]))
    const waitingFor = waitingForOf(cluster, shown)
    if (last === null || last.cluster !== cluster || last.waitingFor !== waitingFor || !sameValues(last.utilizations, utilizations)) last = { cluster, utilizations, waitingFor }
    return last
  }
}

// 떠 있는 상자 곁의 까닭은 한 줄이다. 고른 Deployment 의 것이 떠 있으면 그것의 까닭, 다른 것만 떠 있으면 클러스터 전체로 본 까닭이다
function waitingForOf({ waiting, waitingPods, cappedBy }: ClusterData, shown: ShownCluster): WaitingFor | null {
  if (waiting === 0) return null
  const cap = waitingPods.some(({ other }) => !other) ? cappedBy : cappedByOf(shown, undefined, null)
  return cap === null || cap === 'pods' ? 'starting' : cap // 파드 최대는 더 만들지 못하는 까닭이지, 떠 있는 파드가 기다리는 까닭이 아니다
}

function sameValues(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>): boolean {
  return before.size === after.size && [...after].every(([id, value]) => before.get(id) === value)
}
