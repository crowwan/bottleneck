import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { formatElapsed } from '../display/format'
import { axisRatio, LANE_VIEW, markerSide, percent, tickAlign } from './geometry'
import type { GraphAxis, GraphMarkerData } from './graphData'
import { LineKey } from './LineKey'
import './Graph.css'

type GraphFrameProps = {
  label: string // 그래프의 이름("시간에 따른 트래픽과 응답 시간")
  axis: GraphAxis
  lanes: 1 | 2 // 칸의 수. 하나면 위 칸(초당 양 · 쌓인 것)뿐이고 응답 시간의 칸이 없다
  now: GraphMarkerData | null // 지금 선과 이름표. 아직 돌지 않았으면 null
  pointer?: GraphMarkerData | null // 포인터를 올린 시각의 선과 이름표
  narrow?: boolean // 그래프가 짧은가(이름표가 왼쪽으로 넘어가는 자리가 다르다)
  // 포인터가 올라 있는 자리(축의 비율 0~1), 벗어나면 null. 터치는 누르고 있는 동안이다(손을 떼면 벗어난 것으로 온다)
  onPointer?(ratio: number | null): void
  children: ReactNode // 눈금과 칸의 선. 지금 선만 움직일 때 다시 그리지 않게 부르는 쪽이 memo 로 감싼다
}

// 시간 축 그래프의 틀(SPEC-005 "그래프 띠"). 전체(OverviewGraph)와 요소(ElementGraph)가 같이 쓴다.
// 지금 선과 이름표는 선들 위에 따로 떠 있어 시각이 가면 transform 만 바뀐다.
// 폭은 CSS 가 정한다: 자리는 모두 축의 비율이라 화면 폭을 재지 않는다
export function GraphFrame({ label, axis, lanes, now, pointer = null, narrow = false, onPointer, children }: GraphFrameProps) {
  const point = onPointer && ((event: PointerEvent<HTMLElement>) => onPointer(pointedRatio(event)))
  const leave = onPointer && (() => onPointer(null))
  return (
    <div className="graph" data-lanes={lanes} role="img" aria-label={label} onPointerDown={point} onPointerMove={point} onPointerLeave={leave} onPointerCancel={leave}>
      {children}
      {now && <Marker axis={axis} marker={now} narrow={narrow} kind="now" />}
      {pointer && <Marker axis={axis} marker={pointer} narrow={narrow} kind="pointer" />}
    </div>
  )
}

// 시간 축의 눈금
export function Ticks({ axis }: { axis: GraphAxis }) {
  return axis.ticks.map((at) => {
    const ratio = axisRatio(axis, at)
    return (
      <span key={at} className="graph-tick" data-align={tickAlign(ratio)} style={{ left: percent(ratio) }}>
        {formatElapsed(at)}
      </span>
    )
  })
}

// 칸 하나. 좌표(LANE_VIEW)를 칸 크기에 맞춰 늘이고, 선 굵기는 CSS 의 non-scaling-stroke 로 그대로 둔다
export function Lane({ name, children }: { name: 'rate' | 'response'; children: ReactNode }) {
  return (
    <svg className="graph-lane" data-lane={name} viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {children}
    </svg>
  )
}

// 세로 선과 이름표. 그래프와 같은 폭의 층을 비율만큼 옮긴다(translateX 의 % 는 제 폭 = 축의 길이)
function Marker({ axis, marker, narrow, kind }: { axis: GraphAxis; marker: GraphMarkerData; narrow: boolean; kind: 'now' | 'pointer' }) {
  const ratio = axisRatio(axis, marker.at)
  const style: CSSProperties & Record<'--marker-at', number> = { transform: `translateX(${percent(ratio)})`, '--marker-at': ratio }
  return (
    <div className="graph-marker graph-rows" data-marker={kind} data-side={markerSide(ratio, narrow)} style={style}>
      <b className="graph-label">{formatElapsed(marker.at)}</b>
      <div className="graph-label">
        {marker.rate.map(({ line, text }, index) => (
          <span key={index} className="graph-label-line">
            {line && <LineKey line={line} />}
            {text}
          </span>
        ))}
      </div>
      {marker.response !== null && (
        <b className="graph-label" data-down={marker.down}>
          {marker.response}
        </b>
      )}
    </div>
  )
}

// 그래프의 폭이 곧 시간 축이다. 누른 채 끌면 그래프 밖에서도 오므로 양 끝에서 멈춘다
function pointedRatio({ clientX, currentTarget }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect()
  return Math.min(1, Math.max(0, (clientX - left) / width))
}
