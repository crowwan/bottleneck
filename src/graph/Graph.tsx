import { memo, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { formatElapsed } from '../display/format'
import { axisRatio, behindPath, LANE_VIEW, linePath, markerSide, sectionOf, stepPath, tickAlign } from './geometry'
import type { GraphData, GraphMarkerData, PickedLines } from './graphData'
import './Graph.css'

type GraphProps = {
  label: string // 그래프의 이름("시간에 따른 트래픽과 응답 시간")
  data: GraphData
  now: GraphMarkerData | null // 지금 선과 이름표. 아직 돌지 않았으면 null
  pointer?: GraphMarkerData | null // 포인터를 올린 시각의 선과 이름표
  narrow?: boolean // 그래프가 짧은가(이름표가 왼쪽으로 넘어가는 자리가 다르다)
  // 포인터가 올라 있는 자리(축의 비율 0~1), 벗어나면 null. 터치는 누르고 있는 동안이다(손을 떼면 벗어난 것으로 온다)
  onPointer?(ratio: number | null): void
}

// 시간 축의 그래프(SPEC-005 "그래프 띠"): 위 칸은 초당 양(큐는 쌓인 것), 아래 칸은 응답 시간. 그릴 값만 받는다.
// 선은 data 가 바뀔 때만 다시 그리고, 지금 선과 이름표는 따로 떠 있어 시각이 가면 transform 만 바뀐다.
// 폭은 CSS 가 정한다: 자리는 모두 축의 비율이라 화면 폭을 재지 않는다
export function Graph({ label, data, now, pointer = null, narrow = false, onPointer }: GraphProps) {
  const point = onPointer && ((event: PointerEvent<HTMLElement>) => onPointer(pointedRatio(event)))
  const leave = onPointer && (() => onPointer(null))
  return (
    <div className="graph" role="img" aria-label={label} onPointerDown={point} onPointerMove={point} onPointerLeave={leave} onPointerCancel={leave}>
      <GraphLines data={data} />
      {now && <Marker data={data} marker={now} narrow={narrow} kind="now" />}
      {pointer && <Marker data={data} marker={pointer} narrow={narrow} kind="pointer" />}
    </div>
  )
}

// 눈금과 두 칸의 선. 점이 수백 개라 지금 선만 움직일 때는 다시 그리지 않는다
const GraphLines = memo(function GraphLines({ data }: { data: GraphData }) {
  const { axis, max, traffic, upcoming, picked, previous, response, nodeUps } = data
  return (
    <>
      {axis.ticks.map((at) => {
        const ratio = axisRatio(axis, at)
        return (
          <span key={at} className="graph-tick" data-align={tickAlign(ratio)} style={{ left: percent(ratio) }}>
            {formatElapsed(at)}
          </span>
        )
      })}
      <div className="graph-rows">
        <Lane name="rate">
          {picked?.kind === 'load' && <LimitLines picked={picked} data={data} />}
          {picked?.kind === 'queue' && previous && <path data-line="previous" d={linePath(previous, axis, picked.max)} />}
          <path data-line="upcoming" d={linePath(upcoming, axis, max)} />
          <path data-line="traffic" d={linePath(traffic, axis, max)} />
          {picked?.kind === 'load' && <path data-line="incoming" d={linePath(picked.incoming, axis, max)} />}
          {picked?.kind === 'queue' && <path data-line="waiting" d={linePath(picked.waiting, axis, picked.max)} />}
        </Lane>
        <Lane name="response">
          <path data-line="response" d={response.lines.map((line) => linePath(line, axis, response.max)).join('')} />
          {response.down.map((span) => (
            <path key={span.from} data-line="response-down" d={response.lines.map((line) => linePath(sectionOf(line, span), axis, response.max)).join('')} />
          ))}
        </Lane>
      </div>
      {/* 못 따라간 동안의 면에 묻히지 않게 선들 위에 그린다. 지금·포인터 이름표는 더 뒤에 그려져 글자가 겹치면 그것이 위다 */}
      <div className="graph-rows">
        {nodeUps.map(({ at, label, side }, index) => (
          <span key={index} className="graph-node-up" data-side={side} style={{ left: percent(axisRatio(axis, at)) }}>
            {label}
          </span>
        ))}
      </div>
    </>
  )
})

// 칸 하나. 좌표(LANE_VIEW)를 칸 크기에 맞춰 늘이고, 선 굵기는 CSS 의 non-scaling-stroke 로 그대로 둔다
function Lane({ name, children }: { name: 'rate' | 'response'; children: ReactNode }) {
  return (
    <svg className="graph-lane" data-lane={name} viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" focusable="false">
      {children}
    </svg>
  )
}

// 처리 한도와 못 따라간 동안의 면. 면의 빨간 테두리가 한도 선 위에 와서 그동안의 한도가 빨갛게 보인다.
// 앞 시험의 점선은 면에 가리지 않게 그 위에 그리고, 두 시험의 한도가 겹치는 동안에도 빨간 테두리가 끊기지 않게 테두리를 한 번 더 긋는다
function LimitLines({ picked, data: { axis, max, previous } }: { picked: Extract<PickedLines, { kind: 'load' }>; data: GraphData }) {
  const behind = picked.behind.map((span) => ({ key: span.from, path: behindPath(picked.incoming, picked.limit, span, axis, max) }))
  return (
    <>
      <path data-line="limit" d={stepPath(picked.limit, axis, max)} />
      {behind.map(({ key, path }) => (
        <path key={key} data-line="behind" d={path} />
      ))}
      {previous && (
        <>
          <path data-line="previous" d={stepPath(previous, axis, max)} />
          {behind.map(({ key, path }) => (
            <path key={key} data-line="behind-edge" d={path} />
          ))}
        </>
      )}
    </>
  )
}

// 세로 선과 이름표. 그래프와 같은 폭의 층을 비율만큼 옮긴다(translateX 의 % 는 제 폭 = 축의 길이)
function Marker({ data, marker, narrow, kind }: { data: GraphData; marker: GraphMarkerData; narrow: boolean; kind: 'now' | 'pointer' }) {
  const ratio = axisRatio(data.axis, marker.at)
  const style: CSSProperties & Record<'--marker-at', number> = { transform: `translateX(${percent(ratio)})`, '--marker-at': ratio }
  return (
    <div className="graph-marker graph-rows" data-marker={kind} data-side={markerSide(ratio, narrow)} style={style}>
      <b className="graph-label">{formatElapsed(marker.at)}</b>
      <div className="graph-label">
        {marker.rate.map((text, index) => (index === 0 ? <b key={index}>{text}</b> : <span key={index}>{text}</span>))}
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

function percent(ratio: number): string {
  return `${Math.round(ratio * 100_000) / 1000}%`
}
