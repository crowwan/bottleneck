import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import type { ClusterData, PodState } from './clusterData'
import { podWordOf } from './clusterText'

type States = ClusterData['states']

// 범례의 말들: 견본 칸과 상태의 말. 클러스터 칸과 안쪽 화면이 같이 쓴다. 놓는 모양은 받는 쪽이 정한다
export function PodWords({ states }: { states: States }) {
  return states.map((state) => <PodWord key={state} state={state} states={states} />)
}

// 올리면 설명 한 줄이 뜬다. 그림에 딸린 것이라 포커스는 받지 않는다(SPEC-010 "클러스터 칸")
function PodWord({ state, states }: { state: PodState; states: States }) {
  const { word, hint } = podWordOf(state, states)
  const { id, anchor, pointer, describedBy } = useWordTip<HTMLSpanElement>()
  return (
    <span ref={anchor} className="cluster-word" {...pointer}>
      <i className="pod" data-pod={state} />
      {word}
      {describedBy && <WordTip id={id} hint={hint} anchor={anchor} />}
    </span>
  )
}
