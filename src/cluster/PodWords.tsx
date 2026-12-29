import type { K8sWord } from '../display/k8sWords'
import { rolloutWords } from '../language/words/rollout'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'
import type { ClusterData, PodState } from './clusterData'
import { podWordOf } from './clusterText'

type States = ClusterData['states']

// 범례의 말들: 견본 칸과 상태의 말, 배포가 진행 중이면(rolling) 끝에 "새 버전"(SPEC-024). 클러스터 칸과 안쪽 화면이 같이 쓴다. 놓는 모양은 받는 쪽이 정한다
export function PodWords({ states, rolling }: { states: States; rolling: boolean }) {
  const words = rolloutWords()
  return (
    <>
      {states.map((state) => (
        <PodWord key={state} state={state} word={podWordOf(state, states)} />
      ))}
      {rolling && <PodWord state="running" fresh word={{ word: words.newVersion, hint: words.newVersionHint }} />}
    </>
  )
}

// 올리면 설명 한 줄이 뜬다. 그림에 딸린 것이라 포커스는 받지 않는다(SPEC-010 "클러스터 칸")
function PodWord({ state, fresh, word: { word, hint } }: { state: PodState; fresh?: boolean; word: K8sWord }) {
  const { id, anchor, pointer, describedBy } = useWordTip<HTMLSpanElement>()
  return (
    <span ref={anchor} className="cluster-word" {...pointer}>
      <i className="pod" data-pod={state} data-new={fresh} />
      {word}
      {describedBy && <WordTip id={id} hint={hint} anchor={anchor} />}
    </span>
  )
}
