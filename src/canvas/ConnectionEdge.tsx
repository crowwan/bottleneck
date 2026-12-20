import { BaseEdge, getStraightPath, type EdgeProps } from '@xyflow/react'
import { ConnectionDots } from '../dots/ConnectionDots'
import type { ConnectionMode } from '../sim/architecture'
import type { ConnectionEdge as ConnectionEdgeType } from './toFlow'
import './ConnectionEdge.css'

// 화살촉 모양의 id. 캔버스가 한 번 그려 두고(ConnectionArrow) 연결 선마다 끝에 붙인다
export const ARROW_ID = 'connection-arrow'

// 연결 선: 두 요소의 붙는 자리를 곧게 잇고, 그 위로 흐르는 점(#27)을 얹는다
export function ConnectionEdge({ id, sourceX, sourceY, targetX, targetY, data }: EdgeProps<ConnectionEdgeType>) {
  const [path] = getStraightPath({ sourceX, sourceY, targetX, targetY })
  return (
    <>
      <ConnectionLine id={id} path={path} mode={data?.mode} />
      <ConnectionDots id={id} x1={sourceX} y1={sourceY} x2={targetX} y2={targetY} />
    </>
  )
}

// 선 하나. 모양(실선·점선)은 방식(data-mode)을 보고 CSS 가 정한다. 디자인 카탈로그도 이것으로 견본을 그린다
export function ConnectionLine({ id, path, mode }: { id?: string; path: string; mode: ConnectionMode | undefined }) {
  return (
    <BaseEdge
      id={id}
      path={path}
      className="connection-line"
      data-mode={mode}
      data-testid="connection"
      markerEnd={`url(#${ARROW_ID})`}
    />
  )
}

// 화살촉. 시안(라)의 삼각형 그대로, 크기는 선 굵기에 비례한다(markerUnits 기본값 strokeWidth)
export function ConnectionArrow() {
  return (
    <svg className="connection-arrow-defs" aria-hidden="true">
      <defs>
        <marker id={ARROW_ID} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path className="connection-arrow" d="M0 0L8 4L0 8z" />
        </marker>
      </defs>
    </svg>
  )
}
