import { formatElapsed } from '../display/format'
import { controlsWords } from '../language/words/controls'
import type { SimLoop } from './simLoop'
import { useSimValue } from './useSimLoop'
import './Elapsed.css'

// 지난 시간(계산의 시각, 분:초). 글자가 바뀔 때(1초마다)만 다시 그린다.
// role="timer" 는 바뀔 때마다 읽지 않는 영역이다(aria-live 기본 off)
export function Elapsed({ loop }: { loop: SimLoop }) {
  const elapsed = useSimValue(loop, (result) => formatElapsed(result.time))

  return (
    <p className="elapsed">
      <span aria-hidden="true">{controlsWords().elapsed}</span>
      <span role="timer" aria-label={controlsWords().elapsed} className="elapsed-value">
        {elapsed}
      </span>
    </p>
  )
}

// 조작 조각의 지난 시간(SPEC-014): "1:45 / 5:00". 뒤는 시험 길이다
export function ElapsedOfTest({ loop, duration }: { loop: SimLoop; duration: number }) {
  const elapsed = useSimValue(loop, (result) => formatElapsed(result.time))
  return <ElapsedOfTestView elapsed={elapsed} duration={duration} />
}

// 모양. 카탈로그도 이것으로 그린다
export function ElapsedOfTestView({ elapsed, duration }: { elapsed: string; duration: number }) {
  return (
    <p className="elapsed-of-test">
      <span role="timer" aria-label={controlsWords().elapsed} className="elapsed-value">
        {elapsed}
      </span>{' '}
      / {formatElapsed(duration)}
    </p>
  )
}
