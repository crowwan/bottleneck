import type { Ref } from 'react'
import { costButtonName, formatHourly } from './costText'
import './Cost.css'

type CostButtonProps = {
  hourly: number // 시간당 값(달러)
  monthly: number // 한 달 값(달러). 접근성 이름에만 쓴다
  short: boolean // 짧은 글자("$0.50/시간"). 폭 1024 미만의 위 줄
  expanded: boolean // 내역이 열렸는가
  onToggle?: () => void // 없으면 펼칠 내역이 없는 것이라 단추가 눌리지 않는다
  controls?: string // 내역의 id
  ref?: Ref<HTMLButtonElement>
}

// 위 줄 요약 뒤의 비용 단추(SPEC-013 "위 줄의 값"). 이름 단추와 같은 모양이고 누르면 내역이 열리고 닫힌다.
// 값은 1초마다 바뀌므로 알림 영역(aria-live)을 두지 않는다
export function CostButton({ hourly, monthly, short, expanded, onToggle, controls, ref }: CostButtonProps) {
  const price = formatHourly(hourly)
  return (
    <button
      ref={ref}
      type="button"
      className="cost-button"
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={costButtonName(hourly, monthly)}
      disabled={onToggle === undefined}
      onClick={onToggle}
    >
      <span>
        {!short && '비용 시간당 '}
        <b className="cost-button-price">{price}</b>
        {short && '/시간'}
      </span>
      <span className="cost-button-mark" aria-hidden="true">
        ▾
      </span>
    </button>
  )
}
