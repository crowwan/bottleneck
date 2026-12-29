import { isRollingOut } from '../display/blocks'
import { panelWords } from '../language/words/panel'
import { rolloutWords } from '../language/words/rollout'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { useWordTip } from '../tip/useWordTip'
import { WordTip } from '../tip/WordTip'

const COMMAND = 'kubectl rollout restart' // 실제로는 이 한 줄이다. 언어를 타지 않는다

// "지금 배포" 단추(SPEC-024). 편집 명령이 아니라 도는 계산을 고친다: 저장되지 않고 되돌리기에 들지 않는다.
// 배포가 진행 중이거나 눌러서 다음 걸음을 기다리는 동안은 꺼져 있다. 꺼져 있어도 포커스는 받는다: 키보드로 누른 자리를 잃지 않는다
export function LiveRolloutButton({ loop, elementId }: { loop: SimLoop; elementId: string }) {
  const isRolling = useSimValue(loop, (result) => isRollingOut(elementId, result))
  const { id, anchor, pointer, focus, describedBy } = useWordTip<HTMLButtonElement>()
  return (
    <>
      <button ref={anchor} type="button" className="panel-button" aria-disabled={isRolling || undefined} aria-describedby={describedBy} {...pointer} {...focus} onClick={() => !isRolling && loop.startRollout(elementId)}>
        {isRolling ? rolloutWords().rollingOut : panelWords().rolloutNow}
      </button>
      {describedBy && <WordTip id={id} hint={COMMAND} anchor={anchor} />}
    </>
  )
}
