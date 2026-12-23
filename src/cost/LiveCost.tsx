import { useEffect, useId, useRef, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useOutsidePress } from '../controls/useOutsidePress'
import type { SimElement } from '../sim/architecture'
import { PRICES_CHECKED_ON } from '../sim/prices'
import { CostBreakdown } from './CostBreakdown'
import { CostButton } from './CostButton'
import { costRowsOf } from './costRows'
import type { CostStore } from './costStore'

type LiveCostProps = {
  costs: CostStore
  elements: readonly SimElement[] // 지금 아키텍처의 요소(줄의 이름과 제품)
  short: boolean // 짧은 글자. 폭 1024 미만
  open: boolean // 내역이 열렸는가. 열린 동안 받는 단축키를 App 이 정해 App 이 갖는다(이름 메뉴와 같다)
  onOpenChange(open: boolean): void
}

// 위 줄의 비용 단추와 그 아래의 내역(SPEC-013). 값은 1초마다, 그리고 고친 순간에 바뀐다(costStore). 단추와 내역이 같은 값을 읽는다.
// 여닫는 규칙은 이름 메뉴(NameMenu)와 같다:
// - 단추를 누르면 열리고 줄 목록에 포커스가 간다(바로 화살표로 스크롤하게). 다시 누르면 닫힌다
// - Esc 는 내역만 닫는다(고른 것을 풀지 않는다). Esc 나 단추로 닫으면 포커스는 단추로
// - 밖을 누르면 닫힌다(포커스는 누른 곳의 것)
// - 내역 안의 Delete · Backspace 는 고른 요소를 지우지 않는다
export function LiveCost({ costs, elements, short, open, onOpenChange }: LiveCostProps) {
  const { lines, hourly, monthly } = useSyncExternalStore(costs.subscribe, costs.get)
  const breakdownId = useId()
  const zone = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const hasLines = lines.length > 0

  // 포커스가 단추에 있거나 갈 곳을 잃었으면(되돌리기로 줄이 모두 없어진 때) 줄 목록으로, 목록이 없으면 단추로.
  // 다른 곳에 있는 포커스는 옮기지 않는다
  useEffect(() => {
    if (!open) return
    const active = document.activeElement
    if (active !== button.current && active !== document.body) return
    const list = zone.current?.querySelector<HTMLElement>('.cost-rows')
    ;(list ?? button.current)?.focus()
  }, [open, hasLines])

  useOutsidePress(zone, open, () => onOpenChange(false))

  function closeToButton(): void {
    onOpenChange(false)
    button.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!open) return
    if (event.key === 'Delete' || event.key === 'Backspace') event.stopPropagation()
    if (event.key !== 'Escape') return
    event.stopPropagation()
    closeToButton()
  }

  return (
    <div ref={zone} className="cost-menu" onKeyDown={onKeyDown}>
      <CostButton
        ref={button}
        hourly={hourly}
        monthly={monthly}
        short={short}
        expanded={open}
        controls={open ? breakdownId : undefined}
        onToggle={() => (open ? closeToButton() : onOpenChange(true))}
      />
      {open && <CostBreakdown id={breakdownId} rows={costRowsOf(lines, elements)} hourly={hourly} monthly={monthly} checkedOn={PRICES_CHECKED_ON} />}
    </div>
  )
}
