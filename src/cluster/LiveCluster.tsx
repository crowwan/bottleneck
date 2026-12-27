import { useState } from 'react'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { Cluster } from './Cluster'
import { createClusterReader } from './clusterView'

// 좁은 화면의 그래프 띠에서 리전마다 도는 계산을 그리는 클러스터 칸. 고르기가 없어 늘 클러스터를 고른 것처럼 그린다. 넓은 화면은 카드의 묶음(panel/LiveClusterGroup)이다.
// 파드·노드의 모습, 걸린 까닭, 무너짐, 이름이 바뀔 때만 다시 그린다(걸음마다가 아니다)
export function LiveCluster({ loop, region }: { loop: SimLoop; region: string }) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(null, clusterArchitecturesOf(loop, region), result))
  return data && <Cluster data={data} />
}
