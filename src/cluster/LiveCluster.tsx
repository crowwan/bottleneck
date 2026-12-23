import { useState } from 'react'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ComputeElement } from '../sim/architecture'
import { Cluster } from './Cluster'
import { createClusterReader } from './clusterView'

// 도는 계산을 그리는 클러스터 칸. 파드·노드의 모습, 걸린 까닭, 무너짐, 이름이 바뀔 때만 다시 그린다(걸음마다가 아니다)
export function LiveCluster({ loop, element }: { loop: SimLoop; element: ComputeElement }) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(element, { current: loop.getArchitecture(), stepped: loop.getSteppedArchitecture(), nextCluster: loop.getNextCluster }, result))
  return data && <Cluster data={data} />
}
