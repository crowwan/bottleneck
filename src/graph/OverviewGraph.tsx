import { memo } from 'react'
import { linePath, sectionOf } from './geometry'
import type { GraphMarkerData, OverviewData } from './graphData'
import { GraphFrame, Lane, Ticks } from './GraphFrame'

type OverviewGraphProps = {
  label: string
  data: OverviewData
  now: GraphMarkerData | null
  pointer?: GraphMarkerData | null
  onPointer?(ratio: number | null): void
}

// 시험 전체의 그래프: 위 칸은 트래픽과 올 모양, 아래 칸은 응답 시간. 그릴 값만 받는다. 선은 data 가 바뀔 때만 다시 그린다.
// 이름표는 어디서나(그래프 판 · 좁은 화면의 띠) 칸 위 시각의 줄에 둔다: 세로 선 옆이면 반을 넘은 뒤 지난 선을 덮는다
export function OverviewGraph({ data, ...frame }: OverviewGraphProps) {
  return (
    <GraphFrame {...frame} axis={data.axis} lanes={2} labels="above">
      <OverviewLines data={data} />
    </GraphFrame>
  )
}

// 눈금과 두 칸의 선. 점이 수백 개라 지금 선만 움직일 때는 다시 그리지 않는다
const OverviewLines = memo(function OverviewLines({ data: { axis, max, traffic, upcoming, response } }: { data: OverviewData }) {
  return (
    <>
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
