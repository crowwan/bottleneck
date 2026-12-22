import type { Kind } from '../sim/architecture'
import { elementCountText, kindCountsText } from './elementsText'
import { SettingsPanel } from './SettingsPanel'

type ElementsPanelProps = {
  kinds: readonly Kind[] // 고른 요소마다의 종류(둘 이상, 차례는 상관없다)
  // 없으면 그 단추가 없다
  onDuplicate?(): void
  onDelete?(): void
}

// 요소를 여럿 골랐을 때의 설정 패널(SPEC-009): 고른 수와 종류마다의 수, "복제", 맨 아래 "지우기"(하나를 골랐을 때와 같은 자리).
// 설정 줄은 없다
export function ElementsPanel({ kinds, onDuplicate, onDelete }: ElementsPanelProps) {
  const head = (
    <div className="panel-head">
      <h2 className="panel-title">{elementCountText(kinds.length)}</h2>
      <span className="panel-kind">{kindCountsText(kinds)}</span>
    </div>
  )
  return (
    <SettingsPanel head={head} onDelete={onDelete}>
      {onDuplicate && (
        <button type="button" className="panel-duplicate" onClick={onDuplicate}>
          복제
        </button>
      )}
    </SettingsPanel>
  )
}
