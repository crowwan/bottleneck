import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { summaryOf, type Summary as SummaryValues } from './summarize'
import './Summary.css'

// 위 줄 오른쪽의 요약(SPEC-002 "위 줄"). 값마다 따로 골라 읽어, 글자가 그대로인 칸은 다시 그리지 않는다
export function Summary({ loop }: { loop: SimLoop }) {
  const responseTime = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).responseTime)
  const errorRate = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).errorRate)
  const firstDown = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).firstDown)

  return <SummaryView responseTime={responseTime} errorRate={errorRate} firstDown={firstDown} />
}

// 요약의 모양. 카탈로그도 이것으로 그린다.
// 알림 영역(role="status")에는 먼저 무너진 곳만 둔다: 그 글자가 바뀔 때만 스크린 리더가 한 번 읽는다.
// 응답 시간·오류율은 걸음마다 바뀌므로 알림 영역 밖에 둔다
export function SummaryView({ responseTime, errorRate, firstDown }: SummaryValues) {
  const down = firstDown !== null
  return (
    <div className="summary">
      <p className="summary-item">
        <span className="summary-label">응답 시간</span> <span className="summary-value">{responseTime}</span>
      </p>
      <p className="summary-item">
        <span className="summary-label">오류율</span> <span className="summary-value">{errorRate}</span>
      </p>
      <p className="summary-item" role="status">
        <span className="summary-label">먼저 무너진 곳</span>{' '}
        <span className="summary-value" data-down={down}>
          {firstDown ?? '없음'}
        </span>
      </p>
    </div>
  )
}
