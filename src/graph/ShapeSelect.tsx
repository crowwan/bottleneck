import { SelectBox, type SelectBoxProps } from '../panel/fields'
import { linePath, LANE_VIEW } from './geometry'
import type { GraphPoint } from './graphData'
import './Graph.css'

type ShapeSelectProps = SelectBoxProps & {
  points: readonly GraphPoint[] // 지금 고른 모양: (시각 비율 0~1, 값 비율 0~1)
}

const WHOLE = { start: 0, end: 1, ticks: [] }

// 조작 줄의 모양 고르는 칸(SPEC-005): 작은 모양 그림(장식) + 고르는 칸. 이름은 받는다("〈발생원 이름〉 모양")
export function ShapeSelect({ points, ...select }: ShapeSelectProps) {
  return (
    <span className="shape-select">
      <svg className="shape-glyph" viewBox={`0 0 ${LANE_VIEW.width} ${LANE_VIEW.height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path data-line="traffic" d={linePath(points, WHOLE, 1)} />
      </svg>
      <SelectBox {...select} />
    </span>
  )
}
