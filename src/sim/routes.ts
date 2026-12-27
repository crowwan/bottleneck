// 사용자를 리전에 나누기 (SPEC-019 "계산에서의 뜻" · "정책 셋")
// Route 53 은 이름만 풀어 주고 요청은 사용자에게서 리전으로 바로 간다. 그래서 사용자 → Route 53 → 리전의 요소를 사용자마다 한 줄의 길로 펴고,
// step.ts 는 사용자가 그 길의 끝을 몫만큼 바로 부른 것으로 센다. 지연은 사용자의 위치에서 리전까지, 타임아웃 · 재시도는 사용자 → Route 53 연결의 값이다
import { isInRegion, type Architecture, type Connection, type RoutingPolicy } from './architecture'
import { latencyMsBetween, placeOf } from './regions'

// 한 사용자에게서 본, Route 53 에 이어진 리전 하나
export type RouteTarget = {
  readonly latencyMs: number // 그 사용자와의 왕복 지연
  readonly weight: number
  readonly primary: boolean
  readonly shifted: number // 이 리전의 몫 가운데 다른 리전으로 옮겨 간 비율(0~1, failover.ts 의 shiftedRatioAt). 건강하면 0
}

// 길 하나: 사용자 → front → Route 53 → back → 리전의 요소
export type Route = {
  readonly source: string // 사용자(요소 id)
  readonly region: string // 가는 리전(id)
  readonly front: Connection
  readonly back: Connection
  readonly latency: number // 사용자와 리전 사이의 왕복 지연(초)
  readonly ratio: number // front 로 가는 것 가운데 이 길로 가는 몫(0~1)
}

// 리전마다의 몫. 차례는 받은 그대로(이은 차례)이고 합은 1 이다. 리전이 없으면 빈 목록
// 옮겨 간 몫은 건강한 리전만 있는 것처럼 정책대로 다시 나눈다. 건강한 리전이 없으면 모두 건강한 것으로 친다(SPEC-020 "넘어가기")
export function routeShares(policy: RoutingPolicy, targets: readonly RouteTarget[]): readonly number[] {
  const shares = healthyShares(policy, targets)
  const healthy = targets.filter(({ shifted }) => shifted === 0)
  if (healthy.length === 0 || healthy.length === targets.length) return shares
  const moved = targets.reduce((total, { shifted }, index) => total + shares[index] * shifted, 0)
  const takers = healthyShares(policy, healthy)
  return targets.map((target, index) => shares[index] * (1 - target.shifted) + (target.shifted === 0 ? moved * takers[healthy.indexOf(target)] : 0))
}

// 모두 건강할 때의 몫
function healthyShares(policy: RoutingPolicy, targets: readonly RouteTarget[]): readonly number[] {
  switch (policy) {
    case 'latency':
      return allTo(targets, targets.findIndex(({ latencyMs }) => latencyMs === Math.min(...targets.map((target) => target.latencyMs))))
    case 'weighted': {
      const total = targets.reduce((sum, { weight }) => sum + weight, 0)
      return targets.map(({ weight }) => (total > 0 ? weight / total : 1 / targets.length))
    }
    case 'failover':
      return allTo(targets, Math.max(0, targets.findIndex(({ primary }) => primary)))
  }
}

function allTo(targets: readonly RouteTarget[], chosen: number): readonly number[] {
  return targets.map((_, index) => (index === chosen ? 1 : 0))
}

// 아키텍처의 모든 길. 사용자의 연결마다, 그 Route 53 에 이은 차례대로. 몫이 0 인 길도 들어 있다
export function routesOf(architecture: Architecture): readonly Route[] {
  const { elements, connections } = architecture
  const byId = new Map(elements.map((element) => [element.id, element]))
  return connections.flatMap((front) => {
    const [user, dns] = [byId.get(front.from), byId.get(front.to)]
    if (user === undefined || dns?.kind !== 'dns') return []
    const ends = connections.flatMap((back) => {
      const target = back.from === dns.id ? byId.get(back.to) : undefined
      if (target === undefined || !isInRegion(target)) return []
      return [{ back, region: target.region, latencyMs: latencyMsBetween(placeOf(architecture, user), placeOf(architecture, target)) }]
    })
    // 리전의 장애(SPEC-020)가 들어오기 전까지 모두 건강하다
    const shares = routeShares(dns.settings.policy, ends.map(({ back: { weight, primary }, latencyMs }) => ({ latencyMs, weight, primary, shifted: 0 })))
    return ends.map(({ back, region, latencyMs }, index): Route => ({ source: user.id, region, front, back, latency: latencyMs / 1000, ratio: shares[index] }))
  })
}
