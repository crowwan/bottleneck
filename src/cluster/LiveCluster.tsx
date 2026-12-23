import { useState } from 'react'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ComputeElement } from '../sim/architecture'
import { Cluster } from './Cluster'
import { createClusterReader } from './clusterView'

// 도는 계산을 그리는 클러스터 칸. picked 는 고른 Deployment, null 이면 클러스터를 고른 것이다.
// 파드·노드의 모습, 걸린 까닭, 무너짐, 이름이 바뀔 때만 다시 그린다(걸음마다가 아니다)
export function LiveCluster({ loop, picked }: { loop: SimLoop; picked: ComputeElement | null }) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(picked, clusterArchitecturesOf(loop), result))
  return data && <Cluster data={data} />
}
