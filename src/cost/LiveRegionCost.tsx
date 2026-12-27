import { useSyncExternalStore } from 'react'
import type { Architecture } from '../sim/architecture'
import { costGroupsOf } from './costRows'
import type { CostStore } from './costStore'
import { hourlyText } from './costText'

// 리전 하나의 시간당 비용(SPEC-018 "리전을 고르고 고치기"). 비용 내역의 그 리전의 묶음과 같은 값이다. 값을 세는 요소가 없으면 0
export function LiveRegionCost({ costs, architecture, region }: { costs: CostStore; architecture: Architecture; region: string }) {
  const { lines } = useSyncExternalStore(costs.subscribe, costs.get)
  return hourlyText(costGroupsOf(lines, architecture).find(({ id }) => id === region)?.hourly ?? 0)
}
