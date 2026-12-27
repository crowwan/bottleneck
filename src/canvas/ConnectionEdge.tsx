import { BaseEdge, EdgeLabelRenderer, getStraightPath, useViewport, type ConnectionLineComponentProps, type EdgeProps } from '@xyflow/react'
import type { CSSProperties } from 'react'
import { THIN_ROAD, type Overflow, type OverflowText, type Road } from '../display/road'
import { ConnectionDots } from '../dots/ConnectionDots'
import type { ConnectionMode } from '../sim/architecture'
import { useTipTrigger } from '../tip/TipContext'
import { connectionTipId } from '../tip/tipStore'
import { useService } from './BlockContext'
import { useInsertable } from './InsertContext'
import type { Line, Point } from '../frames/connectionLine'
import { ARROW_SIZE, bodyEnd, overflowSide, roadLabelAt } from './overflowPlace'
import { useRoad } from './RoadContext'
import { TraceOutline } from './RoadTrace'
import { ServiceLabel } from './ServiceLabel'
import { useRoadTrace } from './TraceContext'
import type { ServicePlace } from '../frames/servicePlace'
import type { ConnectionEdge as ConnectionEdgeType, ElementNode } from './toFlow'
import './ConnectionEdge.css'

// 화살촉 모양의 id. 캔버스가 한 번 그려 두고(ConnectionArrow) 연결 선마다 끝에 붙인다.
// 길(흐르는 선)과 고른 선은 먹색 화살촉: 옅은 길 위에서 회색 화살촉은 묻힌다(SPEC-015)
export const ARROW_ID = 'connection-arrow'
const INK_ARROW_ID = 'connection-arrow-ink'
const INSERT_ARROW_ID = 'connection-arrow-insert'

// 연결 선: 두 요소의 붙는 자리를 곧게 잇고, 그 위로 흐르는 점(#27)을 얹는다
// 선의 굵기는 흐르는 양이다(SPEC-015). 고른 연결(selected)은 둘레에 먹색 테두리가 생기고 굵기는 그대로다
// 선에 올리면 흐르는 양이 뜬다(SPEC-015). Deployment 로 들어오는 호출이면 끝에 Service 이름표가 붙는다(SPEC-010).
// 이름표와 넘침의 빨간 줄은 모든 선·점 위, 블록 아래의 층(EdgeLabelRenderer)에 그려 어느 연결의 길과 점도 덮지 않는다
export function ConnectionEdge({ id, sourceX, sourceY, targetX, targetY, data, selected }: EdgeProps<ConnectionEdgeType>) {
  const service = useService(id)
  const { handlers } = useTipTrigger(connectionTipId(id))
  const trace = useRoadTrace(id)
  const line: Line = { x1: sourceX, y1: sourceY, x2: targetX, y2: targetY }
  return (
    <>
      <g
        className="connection-hover"
        onPointerEnter={handlers.onPointerEnter}
        onPointerMove={handlers.onPointerMove}
        onPointerLeave={handlers.onPointerLeave}
        onPointerDown={handlers.onPointerDown}
      >
        <LiveConnectionLine id={id} x1={sourceX} y1={sourceY} x2={targetX} y2={targetY} mode={data?.mode} selected={selected} />
        <ConnectionDots id={id} x1={sourceX} y1={sourceY} x2={targetX} y2={targetY} />
      </g>
      {/* 전의 굵기는 이 연결의 길과 점 위, 넘침의 빨간 줄 아래에 있다 */}
      {trace && <TraceOutline {...line} width={trace.width} />}
      <EdgeLabelRenderer>
        <LiveOverflow id={id} line={line} service={data?.service} />
        {service && data?.service && <ServiceLabel label={service.label} place={data.service} x={targetX} y={targetY} />}
      </EdgeLabelRenderer>
    </>
  )
}

// 캔버스의 넘침: 넘치는 길에만 빨간 줄과 이름표. 길처럼 자기 값이 바뀔 때만 다시 그린다
function LiveOverflow({ id, line, service }: { id: string; line: Line; service: ServicePlace | undefined }) {
  const { width, overflow } = useRoad(id)
  if (width === null || overflow === undefined) return null
  const side = overflowSide(line, service)
  return (
    <>
      <svg className="overflow-layer" aria-hidden="true" data-connection={id}>
        <OverflowStrip {...line} side={side} roadWidth={width} overflow={overflow} />
      </svg>
      {overflow.label && <OverflowLabel label={overflow.label} at={roadLabelAt(line, side)} />}
    </>
  )
}

type OverflowStripProps = Line & { side: Point; roadWidth: number; overflow: Overflow }

// 못 받는 몫의 빨간 줄(SPEC-015): 길의 한쪽 가장자리를 따라가다 화살촉의 밑변에서 끊긴다. 가장자리로 비키는 거리는 CSS 가 두 굵기에서 구한다
export function OverflowStrip({ x1, y1, x2, y2, side, roadWidth, overflow }: OverflowStripProps) {
  const style: CSSProperties & Record<'--road-w' | '--overflow-w' | '--side-x' | '--side-y', string | number> = {
    '--road-w': `${roadWidth}px`,
    '--overflow-w': `${overflow.width}px`,
    '--side-x': side.x,
    '--side-y': side.y,
  }
  return <path className="overflow-strip" d={bodyPath(x1, y1, x2, y2)} style={style} />
}

// 넘치는 길 곁의 이름표. 두 줄("초당 500" / "한도 400")로 보이고 "초당 500 · 한도 400"으로 읽힌다. 글자는 한 덩어리이고 줄은 CSS(pre)가 바꾼다
export function OverflowLabel({ label: { amount, limit }, at }: { label: OverflowText; at: Point }) {
  return (
    <span className="overflow-label" role="img" aria-label={`${amount} · ${limit}`} style={{ left: at.x, top: at.y }}>
      {`${amount}\n${limit}`}
    </span>
  )
}

type ConnectionLineProps = {
  id?: string
  // 선의 시작과 끝(캔버스 좌표)
  x1: number
  y1: number
  x2: number
  y2: number
  mode: ConnectionMode | undefined
  road?: Road
  // 고른 연결(SPEC-003): 길의 몸통(화살촉의 밑변까지)을 감싸는 먹색 테두리와 먹색 화살촉. 굵기와 방식(이어진 길 · 끊긴 길)은 그대로
  selected?: boolean
  // 끄는 것을 지금 놓으면 끼워질 연결(SPEC-015): 길과 화살촉이 파랗다
  insertable?: boolean
}

// 캔버스의 선: 자기 길의 굵기와 끼워질 연결인지를 저장소에서 읽는다. 굵기가 바뀌면 이 선만 다시 그리고 점은 그대로 흐른다
function LiveConnectionLine({ id, ...line }: ConnectionLineProps & { id: string }) {
  return <ConnectionLine id={id} {...line} road={useRoad(id)} insertable={useInsertable(id)} />
}

// 선 하나. 굵기는 CSS 변수(--road-w)로 넘기고 모양(이어짐 · 끊김)은 방식(data-mode)을 보고 CSS 가 정한다. 디자인 카탈로그도 이것으로 견본을 그린다
export function ConnectionLine({ id, x1, y1, x2, y2, mode, road = THIN_ROAD, selected, insertable }: ConnectionLineProps) {
  const [path] = getStraightPath({ sourceX: x1, sourceY: y1, targetX: x2, targetY: y2 })
  const body = bodyPath(x1, y1, x2, y2)
  const flowing = road.width !== null
  const arrow = insertable ? INSERT_ARROW_ID : flowing || selected ? INK_ARROW_ID : ARROW_ID
  const style: CSSProperties & { '--road-w'?: string } = flowing ? { '--road-w': `${road.width}px` } : {}
  return (
    <g className="connection-road" style={style}>
      {selected && (
        <>
          <path className="connection-outline" d={body} />
          <path className="connection-floor" d={body} />
        </>
      )}
      <BaseEdge
        id={id}
        path={path}
        className="connection-line"
        data-mode={mode}
        data-flowing={flowing || undefined}
        data-selected={selected || undefined}
        data-outage={road.outage}
        data-insertable={insertable || undefined}
        data-testid="connection"
        markerEnd={`url(#${arrow})`}
      />
    </g>
  )
}

// 길의 몸통: 시작에서 화살촉의 밑변까지. 테두리가 화살촉을 지나가면 세모가 묻힌다
function bodyPath(x1: number, y1: number, x2: number, y2: number): string {
  const end = bodyEnd({ x1, y1, x2, y2 })
  const [path] = getStraightPath({ sourceX: x1, sourceY: y1, targetX: end.x, targetY: end.y })
  return path
}

// 잇는 중의 선(SPEC-003): 끈 블록의 붙는 자리에서 포인터까지. 방식은 놓을 때 정해지므로 실선·점선을 고르지 않고 화살촉도 없다
export function ConnectingLine({ path }: { path: string }) {
  return <path className="connecting-line" d={path} data-testid="connecting-line" />
}

// 캔버스의 잇는 중의 선(React Flow 의 connectionLineComponent). 끈 붙는 자리에서 포인터까지 곧게 긋는다.
// React Flow 는 이을 수 있는 블록 위에서 끝을 그 블록의 받는 곳에 붙이지만, 선은 늘 포인터를 따라가게 포인터 자리를 캔버스 좌표로 바꾼다
export function ConnectingFlowLine({ fromX, fromY, pointer }: ConnectionLineComponentProps<ElementNode>) {
  const { x, y, zoom } = useViewport()
  const [path] = getStraightPath({ sourceX: fromX, sourceY: fromY, targetX: (pointer.x - x) / zoom, targetY: (pointer.y - y) / zoom })
  return <ConnectingLine path={path} />
}

// 화살촉. 시안(라)의 삼각형 그대로. 크기는 캔버스의 길이(userSpaceOnUse)라 길이 굵어져도 같다
export function ConnectionArrow() {
  return (
    <svg className="connection-arrow-defs" aria-hidden="true">
      <defs>
        {[ARROW_ID, INK_ARROW_ID, INSERT_ARROW_ID].map((id) => (
          <marker key={id} id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth={ARROW_SIZE} markerHeight={ARROW_SIZE} markerUnits="userSpaceOnUse" orient="auto">
            <path className={id} d="M0 0L8 4L0 8z" />
          </marker>
        ))}
      </defs>
    </svg>
  )
}
