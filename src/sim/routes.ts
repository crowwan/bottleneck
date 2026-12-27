// 사용자를 리전에 나누기 (SPEC-019 "계산에서의 뜻" · "정책 셋")
// Route 53 은 이름만 풀어 주고 요청은 사용자에게서 리전으로 바로 간다. 그래서 사용자 → Route 53 → 리전의 요소를 사용자마다 한 줄의 길로 펴고,
// step.ts 는 사용자가 그 길의 끝을 몫만큼 바로 부른 것으로 센다. 지연은 사용자의 위치에서 리전까지, 타임아웃 · 재시도는 사용자 → Route 53 연결의 값이다
import { isInRegion, regionOf, type Architecture, type Connection, type RoutingPolicy } from './architecture'
import { shiftedRatioAt, type HealthCheck, type Outage } from './failover'
import { healthOf } from './outage'
import { latencyMsBetween, placeOf } from './regions'

// 한 사용자에게서 본, Route 53 에 이어진 리전 하나
export type RouteTarget = {
  readonly latencyMs: number // 그 사용자와의 왕복 지연
  readonly weight: number
  readonly primary: boolean
  readonly healthy: boolean // 건강하지 않다고 판정되지 않았는가(확인 중이면 아직 건강하다)
  readonly shifted: number // 이 리전의 몫 가운데 다른 리전으로 옮겨 간 비율(0~1, failover.ts 의 shiftedRatioAt). 다시 건강해져도 돌아오는 동안은 0 이 아니다
}

// 길 하나: 사용자 → front → Route 53 → back → 리전의 요소. 모양은 시각에 따라 바뀌지 않는다. 몫은 바뀐다(RouteGroup.sharesAt)
export type Route = {
  readonly source: string // 사용자(요소 id)
  readonly region: string // 가는 리전(id)
  readonly front: Connection
  readonly back: Connection
  readonly latency: number // 사용자와 리전 사이의 왕복 지연(초)
}

// 사용자의 연결 하나에서 갈라지는 길들
type RouteGroup = {
  readonly routes: readonly Route[]
  readonly steady: boolean // 몫이 늘 같은가: 이은 리전에 장애가 없다
  readonly sharesAt: (time: number) => readonly number[] // 길마다 front 로 가는 것 가운데 그 길로 가는 몫(0~1)
}

// 길마다의 몫(RouteGroup.sharesAt)
export type RouteRatios = ReadonlyMap<Route, number>

export type Routes = {
  readonly all: readonly Route[] // 사용자의 연결마다, 그 Route 53 에 이은 차례대로. 몫이 0 인 길도 들어 있다
  readonly ratiosAt: (time: number) => RouteRatios
}

// 리전마다의 몫. 차례는 받은 그대로(이은 차례)이고 합은 1 이다. 리전이 없으면 빈 목록
// 옮겨 간 몫은 다른 건강한 리전만 있는 것처럼 정책대로 다시 나눈다. 다른 건강한 리전이 없으면 옮겨 가지 않는다: 모두 건강하지 않으면 평소대로다(SPEC-020 "넘어가기")
export function routeShares(policy: RoutingPolicy, targets: readonly RouteTarget[]): readonly number[] {
  const shares = healthyShares(policy, targets)
  const result = [...shares]
  for (const [index, target] of targets.entries()) {
    const moved = shares[index] * target.shifted
    const takers = targets.filter((other) => other !== target && other.healthy)
    if (moved === 0 || takers.length === 0) continue
    result[index] -= moved
    for (const [order, share] of healthyShares(policy, takers).entries()) result[targets.indexOf(takers[order])] += moved * share
  }
  return result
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

// 아키텍처의 모든 길
export function routesOf(architecture: Architecture): Routes {
  const groups = architecture.connections.flatMap((front) => groupOf(architecture, front) ?? [])
  const ratiosAt = (time: number) => new Map(groups.flatMap(({ routes, sharesAt }) => zipped(routes, sharesAt(time))))
  // 장애가 없으면 몫이 바뀌지 않아 한 번만 구한다
  const steady = groups.every((group) => group.steady) ? ratiosAt(0) : null
  return { all: groups.flatMap(({ routes }) => routes), ratiosAt: steady === null ? ratiosAt : () => steady }
}

function zipped(routes: readonly Route[], shares: readonly number[]): (readonly [Route, number])[] {
  return routes.map((route, index) => [route, shares[index]] as const)
}

// 사용자에게서 Route 53 으로 가는 연결이 아니면 null
function groupOf(architecture: Architecture, front: Connection): RouteGroup | null {
  const { elements, connections } = architecture
  const [user, dns] = [front.from, front.to].map((id) => elements.find((element) => element.id === id))
  if (user === undefined || dns?.kind !== 'dns') return null
  const { policy, healthCheck } = dns.settings
  const ends = connections.flatMap((back) => {
    const target = back.from === dns.id ? elements.find(({ id }) => id === back.to) : undefined
    if (target === undefined || !isInRegion(target)) return []
    const latencyMs = latencyMsBetween(placeOf(architecture, user), placeOf(architecture, target))
    const route: Route = { source: user.id, region: target.region, front, back, latency: latencyMs / 1000 }
    return [{ route, latencyMs, outage: regionOf(architecture, target)?.outage }]
  })
  return {
    routes: ends.map(({ route }) => route),
    steady: ends.every(({ outage }) => outage === undefined),
    sharesAt: (time) => routeShares(policy, ends.map(({ route: { back }, latencyMs, outage }) => ({ latencyMs, weight: back.weight, primary: back.primary, ...failoverOf(outage, healthCheck, time) }))),
  }
}

function failoverOf(outage: Outage | undefined, check: HealthCheck, time: number): Pick<RouteTarget, 'healthy' | 'shifted'> {
  return { healthy: healthOf(outage, check, time).kind !== 'unhealthy', shifted: outage === undefined ? 0 : shiftedRatioAt(outage, check, time) }
}
