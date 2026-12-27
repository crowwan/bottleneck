import { useState } from 'react'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ComputeElement } from '../sim/architecture'
import { InsideStage, type InsideStageProps } from './InsideStage'
import { createInsideReader } from './insideView'

type LiveInsideProps = Omit<InsideStageProps, 'data'> & {
  loop: SimLoop
  region: string // 어느 리전(id)의 클러스터인가
  picked: ComputeElement | null // 고른 Deployment, null 이면 클러스터나 노드를 고른 것이다
}

// 도는 계산에 이은 안쪽 화면. 바깥 캔버스와 달리 막지 않은 고리를 읽는다
export function LiveInside({ loop, region, picked, ...stage }: LiveInsideProps) {
  const [read] = useState(createInsideReader)
  const data = useSimValue(loop, (result) => read(picked, clusterArchitecturesOf(loop, region), result))
  return data && <InsideStage data={data} {...stage} />
}
