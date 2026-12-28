import type { Ref } from 'react'
import { costButtonName, formatHourly } from './costText'
import { unitWords } from '../language/words/units'
import './Cost.css'

type CostButtonProps = {
  hourly: number // 시간당 값(달러)
  monthly: number // 한 달 값(달러). 접근성 이름에만 쓴다
  expanded: boolean // 내역이 열렸는가
  onToggle(): void
  controls?: string // 내역의 id
  ref?: Ref<HTMLButtonElement>
}

// 요약 뒤의 비용 단추(SPEC-013 "위 줄의 값"). 글자는 "$0.50/시간"이고, "비용"과 한 달 값은 접근성 이름과 내역에 있다. 이름 단추와 같은 모양이고 누르면 내역이 열리고 닫힌다.
// 값은 1초마다 바뀌므로 알림 영역(aria-live)을 두지 않는다
export function CostButton({ hourly, monthly, expanded, onToggle, controls, ref }: CostButtonProps) {
  const price = formatHourly(hourly)
  return (
    <button
      ref={ref}
      type="button"
      className="cost-button"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={costButtonName(hourly, monthly)}
      onClick={onToggle}
    >
      <span>
        <b className="cost-button-price">{price}</b>
        {unitWords().perHourMark}
      </span>
      <span aria-hidden="true">▾</span>
    </button>
  )
}
