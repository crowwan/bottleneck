import { useState } from 'react'
import type { ClusterData } from '../cluster/clusterData'
import { createPodStatesReader, createRollingReader } from '../cluster/podStates'
import { PodWords } from '../cluster/PodWords'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import '../cluster/Cluster.css'
import './PodLegend.css'

// 안쪽 그림의 상자 다섯이 무엇인가(SPEC-022). 그림의 이름표(요약 문장)가 파드의 수를 상태마다 말해 읽히지 않는다(막대의 범례와 같다)
export function PodLegend({ states, rolling = false }: { states: ClusterData['states']; rolling?: boolean }) {
  return (
    <div className="pod-legend" aria-hidden="true">
      <PodWords states={states} rolling={rolling} />
    </div>
  )
}

// 도는 계산에 이은 것. 준비 확인도 끝나는 시간도 없는 문서에서는 배포하는 동안에만 있다: 앞 버전의 문서는 화면까지 앞과 같다
export function LivePodLegend({ loop, region }: { loop: SimLoop; region: string }) {
  const [read] = useState(createPodStatesReader)
  const [readRolling] = useState(createRollingReader)
  const states = useSimValue(loop, (result) => read(clusterArchitecturesOf(loop, region), result))
  const rolling = useSimValue(loop, (result) => readRolling(clusterArchitecturesOf(loop, region), result))
  return rolling || states.includes('notReady') || states.includes('terminating') ? <PodLegend states={states} rolling={rolling} /> : null
}
