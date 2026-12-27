import { useState } from 'react'
import { CAP_LABELS } from '../cluster/clusterText'
import { createClusterReader } from '../cluster/clusterView'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ComputeElement } from '../sim/architecture'
import { PanelNote } from './fields'

// 클러스터 안에서 Deployment 를 고른 카드의 한 줄 "파드 최대"(SPEC-017). 걸리지 않았으면 없다.
// 다른 까닭(노드 최대 · 노드보다 큰 파드)은 그림의 떠 있는 상자 곁에 있다
export function LivePodCap({ loop, picked }: { loop: SimLoop; picked: ComputeElement }) {
  const [read] = useState(createClusterReader)
  const capped = useSimValue(loop, (result) => read(picked, clusterArchitecturesOf(loop, picked.region), result)?.cappedBy === 'pods')
  return capped && <PanelNote>{CAP_LABELS.pods}</PanelNote>
}
