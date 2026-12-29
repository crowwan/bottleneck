import type { CSSProperties } from 'react'
import { rolloutWords } from '../language/words/rollout'
import { axisRatio, percent } from './geometry'
import type { ElementData, GraphPoint } from './graphData'
import { outageBands, outageWordRow } from './outagePlace'

// "Rollout" 이 걸치는 폭(축의 비율). 카드 안의 그래프는 262px 이다
const WORD_W = 0.24

// 배포의 구간(SPEC-024): 옅은 회색 면과 위 끝의 선, 돌리기 전부터 그 시각까지는 적어 둔 시작의 세로 점선. 자리의 규칙은 리전 장애의 구간(OutageBands)과 같다.
// 배포가 여럿이어도 글자는 앞의 것에 하나다: 짧은 배포가 이어지면 글자끼리 겹친다
export function RolloutBands({ data: { axis, picked, rollout, previous = [] } }: { data: ElementData }) {
  if (rollout === undefined) return null
  const { spans, planned } = rollout
  const lines: ReadonlyArray<readonly GraphPoint[]> = picked.kind === 'load' ? [picked.incoming, picked.limit, previous] : []
  // 앞의 것을 나중에 그린다: 짧은 구간 밖으로 나온 글자가 다음 구간에 덮이지 않는다
  const bands = outageBands(spans, axis).reverse()
  const first = bands.at(-1)?.from
  return (
    <div className="graph-rows">
      {bands.map(({ from, to }) => {
        const at = axisRatio(axis, from)
        const style: CSSProperties & Record<'--outage-at', number> = { left: percent(at), width: percent(axisRatio(axis, to) - at), '--outage-at': at }
        return (
          <div key={from} className="graph-rollout" data-word={outageWordRow(lines, from, axis, picked.max, WORD_W)} style={style}>
            {from === first && <span className="graph-rollout-word">{rolloutWords().band}</span>}
          </div>
        )
      })}
      {planned !== null && <span className="graph-rollout-start" style={{ left: percent(axisRatio(axis, planned)) }} />}
    </div>
  )
}
