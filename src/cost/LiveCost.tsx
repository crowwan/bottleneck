import { useSyncExternalStore } from 'react'
import { CostButton } from './CostButton'
import type { CostStore } from './costStore'

type LiveCostProps = {
  costs: CostStore
  short: boolean // 짧은 글자. 폭 1024 미만
}

// 위 줄의 비용(SPEC-013). 값은 1초마다, 그리고 고친 순간에 바뀐다(costStore).
// 내역(#278)은 이 칸(.cost-menu) 안에 붙는다: 펼침 상태를 갖고 단추에 onToggle 을 주면 단추가 눌린다
export function LiveCost({ costs, short }: LiveCostProps) {
  const { hourly, monthly } = useSyncExternalStore(costs.subscribe, costs.get)
  return (
    <div className="cost-menu">
      <CostButton hourly={hourly} monthly={monthly} short={short} expanded={false} />
    </div>
  )
}
