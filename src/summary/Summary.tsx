import type { SimLoop } from '../loop/simLoop'
import { outageLabel } from '../element/kinds'
import { summaryWords } from '../language/words/summary'
import { useSimValue } from '../loop/useSimLoop'
import { NO_VALUE, summaryOf, type Summary as SummaryValues } from './summarize'
import './Summary.css'

// 좁은 화면의 위 줄에 두는 요약(SPEC-002 "위 줄")
export function Summary({ loop }: { loop: SimLoop }) {
  return <SummaryView {...useSummary(loop)} />
}

// 넓은 화면의 요약 조각(SPEC-014 "요약 조각"). brief 면 답만(폭 1024 미만)
export function SummaryPiece({ loop, brief }: { loop: SimLoop; brief: boolean }) {
  return <SummaryPieceView values={useSummary(loop)} brief={brief} />
}

// 값마다 따로 골라 읽어, 글자가 그대로면 다시 그리지 않는다
function useSummary(loop: SimLoop): SummaryValues {
  const responseTime = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).responseTime)
  const errorRate = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).errorRate)
  const firstDown = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).firstDown)
  const outage = useSimValue(loop, (result) => summaryOf(loop.getArchitecture(), result).outage)
  return { responseTime, errorRate, firstDown, outage }
}

// 요약의 모양. 카탈로그도 이것으로 그린다.
// 알림 영역(role="status")에는 먼저 무너진 곳만 둔다: 그 글자가 바뀔 때만 스크린 리더가 한 번 읽는다.
// 응답 시간·오류율은 걸음마다 바뀌므로 알림 영역 밖에 둔다
export function SummaryView({ responseTime, errorRate, firstDown, outage }: SummaryValues) {
  const words = summaryWords()
  return (
    <div className="summary">
      <SummaryItem label={words.responseTime} value={responseTime} />
      <SummaryItem label={words.errorRate} value={errorRate} />
      <p className="summary-item" role="status">
        <span className="summary-label">{outage === null ? words.firstDown : outageLabel()}</span>{' '}
        <span className="summary-value" data-down={firstDown !== null || outage !== null}>
          {firstDown ?? outage ?? words.none}
        </span>
      </p>
    </div>
  )
}

type SummaryPieceViewProps = {
  values: SummaryValues | null // 돌 계산이 없으면(문제 목록 화면) null. 버텼는지 모르므로 "모두 버팀"이라 하지 않는다
  brief: boolean
}

// 요약 조각의 모양: 답(먼저 무너진 곳, 없으면 장애 중인 리전, 그것도 없으면 "모두 버팀")이 맨 앞이고 그것만 굵다. 알림 영역은 여기서도 답 하나다
export function SummaryPieceView({ values, brief }: SummaryPieceViewProps) {
  const { responseTime, errorRate, firstDown, outage } = values ?? { responseTime: NO_VALUE, errorRate: NO_VALUE, firstDown: NO_VALUE, outage: null }
  const words = summaryWords()
  return (
    <div className="summary-brief">
      <p className="summary-answer" role="status" data-down={values !== null && (firstDown !== null || outage !== null)}>
        {firstDown === null ? (
          <span>{outage === null ? words.allHealthy : words.outageIn(outage)}</span>
        ) : (
          <>
            <span className="summary-answer-label">{words.firstDown}</span> <span>{firstDown}</span>
          </>
        )}
      </p>
      {!brief && (
        <>
          <SummaryItem label={words.responseTime} value={responseTime} />
          <SummaryItem label={words.errorRate} value={errorRate} />
        </>
      )}
    </div>
  )
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <p className="summary-item">
      <span className="summary-label">{label}</span> <span className="summary-value">{value}</span>
    </p>
  )
}
