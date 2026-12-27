import { useState } from 'react'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { clusterCountsText } from './clusterText'
import { createRunningPodsReader } from './clusterView'

// 클러스터를 고른 패널의 "Deployment 2개 · 파드 12". Deployment 는 지금 문서의 그 리전의 것, 파드는 도는 계산의 것이라 수가 바뀔 때만 다시 그린다
export function LiveClusterCounts({ loop, region, deployments }: { loop: SimLoop; region: string; deployments: number }) {
  const [read] = useState(createRunningPodsReader)
  const pods = useSimValue(loop, (result) => read(clusterArchitecturesOf(loop, region), result))
  return clusterCountsText(deployments, pods)
}
