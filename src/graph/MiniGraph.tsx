import { graphWords } from '../language/words/graph'
import { axisRatio, LANE_VIEW, linePath } from './geometry'
import type { OverviewData } from './graphData'
import { outageBands } from './outagePlace'
import './Graph.css'

type MiniGraphProps = {
  data: OverviewData
  open: boolean // 그래프 판이 펼쳐져 있는가
  onToggle(): void
  sheetId: string // 그래프 판의 id
}

// 조작 조각의 작은 그래프(SPEC-014): 시험 전체의 트래픽 · 올 모양 · 지금 선, 축 아래에 먼저 무너진 곳이 있던 동안의 빨간 줄. 장애의 구간(SPEC-020)은 면뿐이다(글자와 세로선은 판에).
// 그래프 판을 여닫는 단추이고 그림은 읽히지 않는다(값은 요약 조각과 판에 있다). 기록이 바뀔 때(1초마다)만 다시 그린다
export function MiniGraph({ data: { axis, max, traffic, upcoming, response, outage }, open, onToggle, sheetId }: MiniGraphProps) {
  const xOf = (at: number): number => Math.round(axisRatio(axis, at) * LANE_VIEW.width)
  const now = traffic.at(-1)?.[0]
  return (
    <button type="button" className="mini-graph" aria-label={graphWords().graph} aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={onToggle}>
      <svg className="mini-graph-lines" viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {outage && outageBands(outage.spans, axis).map(({ from, to }) => <path key={from} data-line="outage" d={`M${xOf(from)} 0H${xOf(to)}V${LANE_VIEW.height}H${xOf(from)}Z`} />)}
        <path data-line="upcoming" d={linePath(upcoming, axis, max)} />
        <path data-line="traffic" d={linePath(traffic, axis, max)} />
        {now !== undefined && <path data-line="now" d={`M${xOf(now)} 0V${LANE_VIEW.height}`} />}
      </svg>
      <svg className="mini-graph-down" viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {response.down.map(({ from, to }) => (
          <path key={from} data-line="down" d={`M${xOf(from)} 50H${xOf(to)}`} />
        ))}
      </svg>
    </button>
  )
}
