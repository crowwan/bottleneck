import { formatPercent } from '../display/format'
import { KindIcon } from './KindIcon'
import { useLanguage } from '../language/useLanguage'
import { elementWords } from '../language/words/element'
import type { Kind } from '../sim/architecture'
import { outageLabel, stateLabel, type ElementState } from './kinds'
import { StatusBadge } from './StatusBadge'
import './ElementBlock.css'

// 화면에 그릴 값만 받는다. 계산(src/sim)에서는 종류 이름(Kind)만 가져오고 계산 결과의 모양에는 기대지 않는다
interface SourceBlockProps {
  kind: 'source'
  name: string
  // 발생원은 처리 한도가 없어 늘 괜찮음이고 게이지 없이 숫자 하나(보내는 양)만 보인다
  primary: string
}

// Route 53(SPEC-019). 한도가 없어 게이지 없이 지나가는 양만 보이고, 나가는 연결이 없을 때만 배지가 붙는다
interface DnsBlockProps {
  kind: 'dns'
  name: string
  state: ElementState
  badge?: string
  primary: string
}

interface MeasuredBlockProps {
  kind: Exclude<Kind, 'source' | 'dns'>
  name: string
  state: ElementState
  // 게이지가 찬 정도. 사용률(0~1, 100% 를 넘으면 1 보다 크다), 큐는 대기 시간 ÷ 기다려도 되는 시간.
  // null 은 처리 한도가 없어 사용률이 없는 요소(게이지는 빈 채)
  usage: number | null
  // 개수가 있는 요소(파드 등)는 개수만큼의 칸으로, 없으면 막대로 그린다
  cells?: number
  // 숫자 하나: 게이지와 같은 값의 글자("83%", 한도가 없으면 "—", 끝없이 기다리는 큐는 "막힘")
  primary: string
  // 배지 글자(밀림, 쌓이는 중, 먼저 무너짐 …). 없으면 상태 이름. 괜찮음은 이 글자가 있을 때만 배지가 붙는다(쉬는 중)
  badge?: string
  // 리전 장애로 멈춘 요소(SPEC-020). 흐리게 그리고, 상태를 판정하지 않으므로 상태 대신 "리전 장애"로 읽힌다. 이때 usage 는 null 이다
  outage?: boolean
}

export type ElementBlockProps = SourceBlockProps | DnsBlockProps | MeasuredBlockProps

// 블록 값이 아니라 캔버스가 붙이는 표시
type BlockMarks = {
  // 블록의 자세한 값(올리면 뜨는 정보)이 떠 있을 때 그 id
  describedBy?: string
  // 고른 블록(SPEC-003): 상태 테두리 바깥에 먹색 링. 이름 끝에 "고름"
  selected?: boolean
  // 잇는 동안 이을 수 없어 흐려진 블록(SPEC-003)
  dimmed?: boolean
  // 고치기 전의 막대의 값(SPEC-015 "바꾼 흔적"). 막대에 세로 눈금으로 남는다
  usageBefore?: number
}

// 요소 블록: 종류 그림 + 게이지 + 숫자 하나 + 아래 이름표 + 위 상태 배지.
// 이름표와 배지는 블록 이름("이름, 상태, 사용률")에 들어 있어 따로 읽히지 않게 숨긴다
export function ElementBlock(props: ElementBlockProps & BlockMarks) {
  useLanguage() // React Flow 가 요소 모양을 memo 로 감싸고, 괜찮은 블록은 값이 언어와 상관없이 같다. 읽히는 이름은 여기서 붙으므로 스스로 구독한다
  const state = props.kind === 'source' ? 'ok' : props.state
  const badge = props.kind === 'source' ? undefined : props.badge
  const label = badge ?? stateLabel(state)
  const outage = 'outage' in props && props.outage === true
  const reading = readingOf(props)
  const picked = props.selected ? `, ${elementWords().picked}` : ''

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={`${props.name}, ${outage ? outageLabel() : label}, ${reading}${picked}`}
      aria-describedby={props.describedBy}
      className="element-block"
      data-kind={props.kind}
      data-state={state}
      data-selected={props.selected || undefined}
      data-dimmed={props.dimmed || undefined}
      data-outage={outage || undefined}
    >
      <KindIcon kind={props.kind} />
      {'usage' in props && <Gauge usage={props.usage} cells={props.cells} before={props.usageBefore} />}
      <span className="element-block-primary">{props.primary}</span>
      {(state !== 'ok' || badge !== undefined) && (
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

// 블록 이름의 셋째 조각: 발생원은 보내는 양, Route 53 은 지나가는 양, 큐는 대기(기다려도 되는 시간의 몇 %), 그 밖은 사용률(없으면 "사용률 없음").
// 모두 블록의 숫자 그대로라 보이는 글자와 읽히는 글자가 같다
function readingOf(props: ElementBlockProps): string {
  if (!('usage' in props)) return props.primary
  if (props.kind === 'queue') return elementWords().waiting(props.primary)
  if (props.usage === null) return elementWords().noUtilization
  return elementWords().utilization(props.primary)
}

// 게이지: 사용률만큼 찬다. 100% 를 넘어도 꽉 찬 데서 멈추고, 사용률이 없으면 빈 채다. 값은 옆 숫자로도 읽혀 장식으로 둔다.
// 전의 눈금은 숫자가 붙지 않으므로 이름으로 읽힌다
function Gauge({ usage, cells, before }: { usage: number | null; cells?: number; before?: number }) {
  return (
    <span className="gauge">
      {cells === undefined ? <GaugeBar filled={filledOf(usage)} /> : <GaugeCells filled={filledOf(usage)} cells={cells} />}
      {before !== undefined && <span className="gauge-before" role="img" aria-label={elementWords().before(formatPercent(before))} style={{ left: `${filledOf(before) * 100}%` }} />}
    </span>
  )
}

function filledOf(usage: number | null): number {
  return Math.min(Math.max(usage ?? 0, 0), 1)
}

function GaugeCells({ filled, cells }: { filled: number; cells: number }) {
  const on = Math.round(filled * cells)
  return (
    <span className="gauge-cells" aria-hidden="true">
      {Array.from({ length: cells }, (_, index) => (
        <span key={index} className="gauge-cell" data-testid="gauge-cell" data-on={index < on} />
      ))}
    </span>
  )
}

function GaugeBar({ filled }: { filled: number }) {
  return (
    <span className="gauge-bar" aria-hidden="true">
      <span className="gauge-fill" data-testid="gauge-fill" style={{ width: `${Math.round(filled * 1000) / 10}%` }} />
    </span>
  )
}
