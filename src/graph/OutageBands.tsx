import type { CSSProperties } from 'react'
import { graphWords } from '../language/words/graph'
import { axisRatio, percent } from './geometry'
import type { OverviewData } from './graphData'
import { outageBands, outageWordRow } from './outagePlace'

// 장애의 구간(SPEC-020): 두 칸에 걸친 옅은 면과 그 위의 "장애". 눈금과 선보다 먼저 그려 아무것도 가리지 않는다.
// "지금"과 상관없이 받은 구간을 그리므로 돌리기 전에도 보인다
export function OutageBands({ data: { axis, max, traffic, upcoming, outage } }: { data: OverviewData }) {
  if (outage === undefined) return null
  return (
    <div className="graph-rows">
      {outageBands(outage.spans, axis).map(({ from, to }) => {
        const at = axisRatio(axis, from)
        const style: CSSProperties & Record<'--outage-at', number> = { left: percent(at), width: percent(axisRatio(axis, to) - at), '--outage-at': at }
        return (
          <div key={from} className="graph-outage" data-word={outageWordRow([traffic, upcoming], from, axis, max)} style={style}>
            <span className="graph-outage-word">{graphWords().outage}</span>
          </div>
        )
      })}
    </div>
  )
}
