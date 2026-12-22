import { STATE_LABELS, type ElementState } from './kinds'
import { StatusBadge } from './StatusBadge'
import './ElementTip.css'

interface ElementTipProps {
  // 요소 블록이 aria-describedby 로 가리키는 id
  id?: string
  name: string
  state: ElementState
  // 배지 글자. 없으면 상태 이름. 괜찮음은 이 글자가 있을 때만 배지가 붙는다
  badge?: string
  // 종류·제품·설정 한 줄
  description: string
  // 값 목록 [이름, 값]. 따라 무너졌으면 원인도 여기에 넣는다
  rows: ReadonlyArray<readonly [string, string]>
}

// 요소에 올리면 뜨는 정보(모양만). 위치와 나타나는 때는 부모가 정한다(SPEC-002). 누를 것을 넣지 않는다
export function ElementTip({ id, name, state, badge, description, rows }: ElementTipProps) {
  return (
    <div id={id} role="tooltip" className="element-tip">
      <div className="element-tip-head">
        <span className="element-tip-name">{name}</span>
        {(state !== 'ok' || badge !== undefined) && <StatusBadge state={state} label={badge ?? STATE_LABELS[state]} />}
      </div>
      <p className="element-tip-description">{description}</p>
      <dl className="element-tip-values">
        {rows.map(([term, value]) => (
          <div key={term} className="element-tip-row">
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
