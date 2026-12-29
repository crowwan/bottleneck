import { useSyncExternalStore } from 'react'
import { isRollingOut } from '../display/blocks'
import { progressText, rollingSummary, rolloutFailuresText, tookText } from '../display/rolloutText'
import type { GraphHistory } from '../graph/history'
import { rolloutWords } from '../language/words/rollout'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ElementResult, SimResult } from '../sim/step'
import { PanelNote } from './fields'

// 묶음 "배포"의 맨 위(SPEC-024 AC-16): 진행 중이면 "새 버전 3/8 · Ready 6/8", 끝났으면 걸린 시간과, 있었으면 배포 동안 실패한 요청의 수.
// 배포한 적이 없어도 한 줄이 있다: 누른 순간 줄이 생기면 "지금 배포" 단추가 포인터 밑에서 밀린다
export function LiveRolloutStatus({ loop, history, elementId }: { loop: SimLoop; history: GraphHistory; elementId: string }) {
  const text = useSimValue(loop, (result) => statusTextOf(shownElementOf(loop, result, elementId)))
  const isDone = useSimValue(loop, (result) => !isRollingOut(elementId, result) && result.elements.get(elementId)?.rollout?.state === 'finished')
  const failures = useSyncExternalStore(history.subscribe, () => rolloutFailuresText(history.readRollouts(elementId).at(-1)?.failed ?? 0))
  return (
    <>
      <PanelNote>{text}</PanelNote>
      {isDone && failures !== null && <PanelNote>{failures}</PanelNote>}
    </>
  )
}

// 묶음의 접힌 한 줄. 진행 중이 아니면 받은 값의 요약 그대로다
export function LiveRolloutSummary({ loop, elementId, settings }: { loop: SimLoop; elementId: string; settings: string }) {
  return useSimValue(loop, (result) => {
    const rollout = shownElementOf(loop, result, elementId)?.rollout
    return rollout?.state === 'running' ? rollingSummary(rollout) : settings
  })
}

// 멈춘 동안 "지금 배포"를 눌렀으면 다음 한 걸음의 것이다: 클러스터의 모습(shownCluster.ts)과 같은 때를 말한다
function shownElementOf(loop: SimLoop, result: SimResult, elementId: string): ElementResult | undefined {
  const { elements } = result.requestedRollouts.has(elementId) ? loop.getNextResult() : result
  return elements.get(elementId)
}

function statusTextOf(element: ElementResult | undefined): string {
  const rollout = element?.rollout ?? null
  if (rollout === null) return rolloutWords().none
  return rollout.state === 'running' ? progressText(rollout, element?.count ?? 0) : tookText(rollout)
}
