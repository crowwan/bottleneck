import type { CSSProperties, PointerEvent, ReactNode } from 'react'
import { formatElapsed } from '../display/format'
import { axisRatio, LANE_VIEW, markerSide, percent, tickAlign } from './geometry'
import type { GraphAxis, GraphMarkerData, LabelLine } from './graphData'
import { LineKey } from './LineKey'
import './Graph.css'

// 이름표의 자리. beside: 세로 선 옆, 칸마다(칸의 선 위에 뜬다 — 카드의 요소 그래프). above: 칸 위 시각의 줄에 한 줄로(선을 덮지 않는다 — 시험 전체의 그래프, SPEC-014)
type LabelPlace = 'beside' | 'above'

type GraphFrameProps = {
  label: string // 그래프의 이름("시간에 따른 트래픽과 응답 시간")
  axis: GraphAxis
  lanes: 1 | 2 // 칸의 수. 하나면 위 칸(초당 양 · 쌓인 것)뿐이고 응답 시간의 칸이 없다
  now: GraphMarkerData | null // 지금 선과 이름표. 아직 돌지 않았으면 null
  pointer?: GraphMarkerData | null // 포인터를 올린 시각의 선과 이름표
  labels?: LabelPlace
  // 포인터가 올라 있는 자리(축의 비율 0~1), 벗어나면 null. 터치는 누르고 있는 동안이다(손을 떼면 벗어난 것으로 온다)
  onPointer?(ratio: number | null): void
  children: ReactNode // 눈금과 칸의 선. 지금 선만 움직일 때 다시 그리지 않게 부르는 쪽이 memo 로 감싼다
}

// 시간 축 그래프의 틀(SPEC-005 "그래프 띠"). 전체(OverviewGraph)와 요소(ElementGraph)가 같이 쓴다.
// 지금 선과 이름표는 선들 위에 따로 떠 있어 시각이 가면 transform 만 바뀐다.
// 폭은 CSS 가 정한다: 자리는 모두 축의 비율이라 화면 폭을 재지 않는다
export function GraphFrame({ label, axis, lanes, now, pointer = null, labels = 'beside', onPointer, children }: GraphFrameProps) {
  const point = onPointer && ((event: PointerEvent<HTMLElement>) => onPointer(pointedRatio(event)))
  const leave = onPointer && (() => onPointer(null))
  return (
    <div className="graph" data-lanes={lanes} role="img" aria-label={label} onPointerDown={point} onPointerMove={point} onPointerLeave={leave} onPointerCancel={leave}>
      {children}
      {now && <Marker axis={axis} marker={now} labels={labels} kind="now" />}
      {pointer && <Marker axis={axis} marker={pointer} labels={labels} kind="pointer" />}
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
function Marker({ axis, marker, labels, kind }: { axis: GraphAxis; marker: GraphMarkerData; labels: LabelPlace; kind: 'now' | 'pointer' }) {
  const ratio = axisRatio(axis, marker.at)
  const style: CSSProperties & Record<'--marker-at', number> = { transform: `translateX(${percent(ratio)})`, '--marker-at': ratio }
  const timeOnly = marker.rate.length === 0 && marker.response === null
  const texts = (
    <>
      <b className="graph-label">{formatElapsed(marker.at)}</b>
      {marker.rate.length > 0 && (
        <div className="graph-label">
          <LineNames lines={marker.rate} />
        </div>
      )}
      {marker.response !== null && (
        <b className="graph-label" data-down={marker.down}>
          {marker.response}
        </b>
      )}
    </>
  )
  return (
    <div className="graph-marker graph-rows" data-marker={kind} data-side={markerSide(ratio, timeOnly)} style={style}>
      {labels === 'above' ? <div className="graph-label-row">{texts}</div> : texts}
    </div>
  )
}

// 선의 이름이나 값. 선의 것이면 앞에 견본이 붙는다
export function LineNames({ lines }: { lines: readonly LabelLine[] }) {
  return lines.map(({ line, text }, index) => (
    <span key={index} className="graph-label-line">
      {line && <LineKey line={line} />}
      {text}
    </span>
  ))
}

// 그래프의 폭이 곧 시간 축이다. 누른 채 끌면 그래프 밖에서도 오므로 양 끝에서 멈춘다
function pointedRatio({ clientX, currentTarget }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect()
  return Math.min(1, Math.max(0, (clientX - left) / width))
}
