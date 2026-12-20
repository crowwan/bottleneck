import { formatElapsed } from '../display/format'
import type { SimLoop } from './simLoop'
import { useSimValue } from './useSimLoop'
import './Elapsed.css'

// 지난 시간(계산의 시각, 분:초). 글자가 바뀔 때(1초마다)만 다시 그린다.
// role="timer" 는 바뀔 때마다 읽지 않는 영역이다(aria-live 기본 off)
export function Elapsed({ loop }: { loop: SimLoop }) {
  const elapsed = useSimValue(loop, (result) => formatElapsed(result.time))

  return (
    <p className="elapsed">
      <span aria-hidden="true">지난 시간</span>
      <span role="timer" aria-label="지난 시간" className="elapsed-value">
        {elapsed}
      </span>
    </p>
  )
}
