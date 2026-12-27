import { axisRatio, LANE_VIEW, linePath } from './geometry'
import type { OverviewData } from './graphData'
import './Graph.css'

type MiniGraphProps = {
  data: OverviewData
  open: boolean // 그래프 판이 펼쳐져 있는가
  onToggle(): void
  sheetId: string // 그래프 판의 id
}

// 조작 조각의 작은 그래프(SPEC-014): 시험 전체의 트래픽 · 올 모양 · 지금 선, 축 아래에 먼저 무너진 곳이 있던 동안의 빨간 줄.
// 그래프 판을 여닫는 단추이고 그림은 읽히지 않는다(값은 요약 조각과 판에 있다). 기록이 바뀔 때(1초마다)만 다시 그린다
export function MiniGraph({ data: { axis, max, traffic, upcoming, response }, open, onToggle, sheetId }: MiniGraphProps) {
  const xOf = (at: number): number => Math.round(axisRatio(axis, at) * LANE_VIEW.width)
  const now = traffic.at(-1)?.[0]
  return (
    <button type="button" className="mini-graph" aria-label="그래프" aria-expanded={open} aria-controls={open ? sheetId : undefined} onClick={onToggle}>
      <svg className="mini-graph-lines" viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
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
