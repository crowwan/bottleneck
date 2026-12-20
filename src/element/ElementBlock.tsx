import { KindIcon } from './KindIcon'
import type { Kind } from '../sim/architecture'
import { STATE_LABELS, type ElementState } from './kinds'
import { StatusBadge } from './StatusBadge'
import './ElementBlock.css'

// 화면에 그릴 값만 받는다. 계산(src/sim)에서는 종류 이름(Kind)만 가져오고 계산 결과의 모양에는 기대지 않는다
interface SourceBlockProps {
  kind: 'source'
  name: string
  // 발생원은 처리 한도가 없어 늘 괜찮음이고 게이지 없이 숫자 하나(보내는 양)만 보인다
  primary: string
}

interface MeasuredBlockProps {
  kind: Exclude<Kind, 'source'>
  name: string
  state: ElementState
  // 사용률(0~1, 100% 를 넘으면 1 보다 크다)
  usage: number
  // 개수가 있는 요소(파드 등)는 개수만큼의 칸으로, 없으면 막대로 그린다
  cells?: number
  // 큰 숫자(왼쪽)와 보조 숫자(오른쪽)
  primary: string
  secondary?: string
  // 배지 글자(밀림, 쌓이는 중, 먼저 무너짐 …). 없으면 상태 이름
  badge?: string
}

export type ElementBlockProps = SourceBlockProps | MeasuredBlockProps

// 요소 블록: 종류 그림 + 게이지 + 숫자 둘 + 아래 이름표 + 위 상태 배지.
// 이름표와 배지는 블록 이름("이름, 상태, 사용률")에 들어 있어 따로 읽히지 않게 숨긴다
export function ElementBlock(props: ElementBlockProps) {
  const state = props.kind === 'source' ? 'ok' : props.state
  const label = (props.kind !== 'source' && props.badge) || STATE_LABELS[state]
  const reading = props.kind === 'source' ? props.primary : `사용률 ${Math.round(props.usage * 100)}%`

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${props.name}, ${label}, ${reading}`}
      className="element-block"
      data-kind={props.kind}
      data-state={state}
    >
      <KindIcon kind={props.kind} />
      {props.kind === 'source' ? (
        <span className="element-block-primary">{props.primary}</span>
      ) : (
        <>
          <Gauge usage={props.usage} cells={props.cells} />
          <span className="element-block-numbers">
            <span className="element-block-primary">{props.primary}</span>
            {props.secondary && <span className="element-block-secondary">{props.secondary}</span>}
          </span>
        </>
      )}
      {state !== 'ok' && (
        <span className="element-block-badge" aria-hidden="true">
          <StatusBadge state={state} label={label} />
        </span>
      )}
      <span className="element-block-name" aria-hidden="true">
        {props.name}
      </span>
    </div>
  )
}

// 게이지: 사용률만큼 찬다. 100% 를 넘어도 꽉 찬 데서 멈춘다. 값은 옆 숫자로도 읽혀 장식으로 둔다
function Gauge({ usage, cells }: { usage: number; cells?: number }) {
  const filled = Math.min(Math.max(usage, 0), 1)

  if (cells !== undefined) {
    const on = Math.round(filled * cells)
    return (
      <span className="gauge gauge-cells" aria-hidden="true">
        {Array.from({ length: cells }, (_, index) => (
          <span key={index} className="gauge-cell" data-testid="gauge-cell" data-on={index < on} />
        ))}
      </span>
    )
  }

  return (
    <span className="gauge gauge-bar" aria-hidden="true">
      <span className="gauge-fill" data-testid="gauge-fill" style={{ width: `${Math.round(filled * 1000) / 10}%` }} />
    </span>
  )
}
