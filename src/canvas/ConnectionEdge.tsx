import { BaseEdge, EdgeLabelRenderer, getStraightPath, useViewport, type ConnectionLineComponentProps, type EdgeProps } from '@xyflow/react'
import type { CSSProperties } from 'react'
import { THIN_ROAD, type Road } from '../display/road'
import { ConnectionDots } from '../dots/ConnectionDots'
import type { ConnectionMode } from '../sim/architecture'
import { useTipTrigger } from '../tip/TipContext'
import { connectionTipId } from '../tip/tipStore'
import { useService } from './BlockContext'
import { useRoad } from './RoadContext'
import { ServiceLabel } from './ServiceLabel'
import type { ConnectionEdge as ConnectionEdgeType, ElementNode } from './toFlow'
import './ConnectionEdge.css'

// 화살촉 모양의 id. 캔버스가 한 번 그려 두고(ConnectionArrow) 연결 선마다 끝에 붙인다.
// 길(흐르는 선)과 고른 선은 먹색 화살촉: 옅은 길 위에서 회색 화살촉은 묻힌다(SPEC-015)
export const ARROW_ID = 'connection-arrow'
const INK_ARROW_ID = 'connection-arrow-ink'
// 화살촉의 길이와 높이(캔버스의 px). 길의 굵기와 상관없이 같다
const ARROW_SIZE = 10.5

// 연결 선: 두 요소의 붙는 자리를 곧게 잇고, 그 위로 흐르는 점(#27)을 얹는다
// 선의 굵기는 흐르는 양이다(SPEC-015). 고른 연결(selected)은 둘레에 먹색 테두리가 생기고 굵기는 그대로다
// Deployment 로 들어오는 호출이면 끝에 Service 이름표가 붙고, 선에 올리면 그 정보가 뜬다(SPEC-010). 이름표는 모든 선·점 위,
// 블록 아래의 층(EdgeLabelRenderer)에 그려 어느 연결의 점도 이름표를 덮지 않는다
export function ConnectionEdge({ id, sourceX, sourceY, targetX, targetY, data, selected }: EdgeProps<ConnectionEdgeType>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY })
  const service = useService(id)
  const { handlers } = useTipTrigger(connectionTipId(id))
  // Service 가 없는 연결에는 뜰 정보가 없다. 감싸는 곳은 그대로 둬 Service 가 생기고 없어져도 점이 처음부터 다시 흐르지 않는다
  return (
    <>
      <g
        className={service ? 'connection-hover' : undefined}
        onPointerEnter={service ? handlers.onPointerEnter : undefined}
        onPointerMove={service ? handlers.onPointerMove : undefined}
        onPointerLeave={service ? handlers.onPointerLeave : undefined}
        onPointerDown={service ? handlers.onPointerDown : undefined}
      >
        <LiveConnectionLine id={id} path={path} mode={data?.mode} selected={selected} />
        <ConnectionDots id={id} x1={sourceX} y1={sourceY} x2={targetX} y2={targetY} />
      </g>
      {service && data?.service && (
        <EdgeLabelRenderer>
          <ServiceLabel label={service.label} place={data.service} x={targetX} y={targetY} />
        </EdgeLabelRenderer>
      )}
    </>
  )
}

type ConnectionLineProps = {
  id?: string
  path: string
  mode: ConnectionMode | undefined
  road?: Road
  // 고른 연결(SPEC-003): 둘레의 먹색 테두리와 먹색 화살촉. 굵기와 방식(이어진 길 · 끊긴 길)은 그대로
  selected?: boolean
}

// 캔버스의 선: 자기 길의 굵기를 저장소에서 읽는다. 굵기가 바뀌면 이 선만 다시 그리고 점은 그대로 흐른다
function LiveConnectionLine({ id, ...line }: ConnectionLineProps & { id: string }) {
  return <ConnectionLine id={id} {...line} road={useRoad(id)} />
}

// 선 하나. 굵기는 CSS 변수(--road-w)로 넘기고 모양(이어짐 · 끊김)은 방식(data-mode)을 보고 CSS 가 정한다. 디자인 카탈로그도 이것으로 견본을 그린다
export function ConnectionLine({ id, path, mode, road = THIN_ROAD, selected }: ConnectionLineProps) {
  const flowing = road.width !== null
  const style: CSSProperties & { '--road-w'?: string } = flowing ? { '--road-w': `${road.width}px` } : {}
  return (
    <g className="connection-road" style={style}>
      {selected && (
        <>
          <path className="connection-outline" d={path} />
          <path className="connection-floor" d={path} />
        </>
      )}
      <BaseEdge
        id={id}
        path={path}
        className="connection-line"
        data-mode={mode}
        data-flowing={flowing || undefined}
        data-selected={selected || undefined}
        data-testid="connection"
        markerEnd={`url(#${flowing || selected ? INK_ARROW_ID : ARROW_ID})`}
      />
    </g>
  )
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
        {[ARROW_ID, INK_ARROW_ID].map((id) => (
          <marker key={id} id={id} viewBox="0 0 8 8" refX="7" refY="4" markerWidth={ARROW_SIZE} markerHeight={ARROW_SIZE} markerUnits="userSpaceOnUse" orient="auto">
            <path className={id} d="M0 0L8 4L0 8z" />
          </marker>
        ))}
      </defs>
    </svg>
  )
}
