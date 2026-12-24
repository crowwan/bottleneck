// 바꾼 흔적(SPEC-015)의 그림: 전의 굵기의 점선 테두리와 이름표. 값은 src/display/trace.ts, 이름표의 자리는 traceLabelPlace.ts
import { useContext, useMemo, useSyncExternalStore } from 'react'
import type { TraceText } from '../display/trace'
import type { Architecture } from '../sim/architecture'
import { connectionLineOf, type Line, type Point } from '../frames/connectionLine'
import { bodyEnd } from './overflowPlace'
import { RoadContext } from './RoadContext'
import { useGoneRoads, useRoadTraces } from './TraceContext'
import { traceLabelPlaces } from './traceLabelPlace'
import './RoadTrace.css'

export const THIN_WIDTH = 1.5 // --edge-w. 네모의 점은 CSS 로 구할 수 없어 값으로 갖는다(같은지는 tokens.test.ts 가 본다)

// 전의 굵기의 네모. 길의 몸통처럼 화살촉의 밑변에서 끝난다. width 가 null 이면 흐르지 않던 가는 선이다
export function TraceOutline({ width, ...line }: Line & { width: number | null }) {
  return <path className="connection-trace" d={outlinePath(line, width ?? THIN_WIDTH)} aria-hidden="true" />
}

export function TraceLabel({ label: { before, after }, at }: { label: TraceText; at: Point }) {
  return (
    <span className="trace-label" role="img" aria-label={`${before} ${after}`} style={{ left: at.x, top: at.y }}>
      {`${before}\n${after}`}
    </span>
  )
}

// 흔적의 이름표들. 서로와 블록 · 다른 이름표를 비켜야 해서 연결마다가 아니라 한꺼번에 놓는다
export function TraceLabels({ architecture }: { architecture: Architecture }) {
  const traces = useRoadTraces()
  const labelled = [...traces].flatMap(([id, { label }]) => (label ? [{ id, label }] : []))
  return labelled.length > 0 && <PlacedLabels architecture={architecture} labelled={labelled} />
}

function PlacedLabels({ architecture, labelled }: { architecture: Architecture; labelled: readonly { id: string; label: TraceText }[] }) {
  const overflowing = useOverflowLabelled(architecture)
  const places = useMemo(() => traceLabelPlaces(architecture, labelled.map(({ id }) => id), new Set(overflowing.split(' '))), [architecture, labelled, overflowing])
  return labelled.map(({ id, label }) => {
    const at = places.get(id)
    return at && <TraceLabel key={id} label={label} at={at} />
  })
}

// 넘침의 이름표가 있는 연결들. 붙고 떨어질 때만 바뀌게 글자 하나로 읽는다
function useOverflowLabelled({ connections }: Architecture): string {
  const roads = useContext(RoadContext)
  if (!roads) throw new Error('흔적의 이름표는 캔버스(RoadContext) 안에서만 그린다')
  return useSyncExternalStore(roads.subscribe, () => connections.filter(({ id }) => roads.get(id).overflow?.label).map(({ id }) => id).join(' '))
}

// 없어진 연결의 테두리. React Flow 에는 그 연결이 없어 전의 두 끝에서 자리를 구한다
export function GoneRoads() {
  return (
    <svg className="gone-roads" aria-hidden="true">
      {useGoneRoads().map(({ id, width, from, to }) => (
        <TraceOutline key={id} {...connectionLineOf(from, to)} width={width} />
      ))}
    </svg>
  )
}

function outlinePath(line: Line, width: number): string {
  const { x1, y1 } = line
  const { x: x2, y: y2 } = bodyEnd(line)
  const length = Math.hypot(x2 - x1, y2 - y1)
  if (length === 0) return ''
  const [dx, dy] = [((y1 - y2) / length) * (width / 2), ((x2 - x1) / length) * (width / 2)]
  return `M${x1 + dx} ${y1 + dy}L${x2 + dx} ${y2 + dy}L${x2 - dx} ${y2 - dy}L${x1 - dx} ${y1 - dy}Z`
}
