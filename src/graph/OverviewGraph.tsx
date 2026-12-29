import { memo, type CSSProperties, type ReactNode } from 'react'
import { useLanguage } from '../language/useLanguage'
import { linePath, sectionOf } from './geometry'
import type { GraphMarkerData, OverviewData } from './graphData'
import { GraphFrame, Lane, Ticks } from './GraphFrame'
import { OutageBands } from './OutageBands'
import { OutageMarks } from './OutageMarks'
import type { OnPointer } from './pointer'

type OverviewGraphProps = {
  label: string
  data: OverviewData
  now: GraphMarkerData | null
  pointer?: GraphMarkerData | null
  onPointer?: OnPointer
  eventMarks?: ReactNode // Events 의 표식의 층(SPEC-023). 그래프 판에만 있다
  eventRows?: number // 그 표식의 줄 수(클러스터마다 하나)
}

// 시험 전체의 그래프: 위 칸은 트래픽과 올 모양, 아래 칸은 응답 시간. 그릴 값만 받는다. 선은 data 가 바뀔 때만 다시 그린다.
// 이름표는 어디서나(그래프 판 · 좁은 화면의 띠) 칸 위 시각의 줄에 둔다: 세로 선 옆이면 반을 넘은 뒤 지난 선을 덮는다.
// 장애가 있으면(SPEC-020) 구간은 그래프 안에, 세로선은 그래프 위의 층에 더한다. Events 의 표식도 그 층이다. 둘 다 없으면 그래프뿐이다
export function OverviewGraph({ data, eventMarks, eventRows = 0, ...frame }: OverviewGraphProps) {
  const { axis, outage } = data
  const graph = (
    <GraphFrame {...frame} axis={axis} lanes={2} labels="above">
      <OverviewLines data={data} />
    </GraphFrame>
  )
  if (outage === undefined && !eventMarks) return graph
  const style: CSSProperties & Record<'--event-rows', number> = { '--event-rows': eventRows }
  return (
    <div className="graph-layers" style={style}>
      {graph}
      {outage && <OutageMarks axis={axis} marks={outage.marks} onPointer={frame.onPointer} />}
      {eventMarks}
    </div>
  )
}

// 눈금과 두 칸의 선. 점이 수백 개라 지금 선만 움직일 때는 다시 그리지 않는다
const OverviewLines = memo(function OverviewLines({ data }: { data: OverviewData }) {
  useLanguage() // memo 안이라 스스로 구독한다(장애의 구간 위의 글자)
  const { axis, max, traffic, upcoming, response } = data
  return (
    <>
      <OutageBands data={data} />
      <Ticks axis={axis} />
      <div className="graph-rows">
        <Lane name="rate">
          <path data-line="upcoming" d={linePath(upcoming, axis, max)} />
          <path data-line="traffic" d={linePath(traffic, axis, max)} />
        </Lane>
        <Lane name="response">
          <path data-line="response" d={response.lines.map((line) => linePath(line, axis, response.max)).join('')} />
          {response.down.map((span) => (
            <path key={span.from} data-line="response-down" d={response.lines.map((line) => linePath(sectionOf(line, span), axis, response.max)).join('')} />
          ))}
        </Lane>
      </div>
    </>
  )
})
