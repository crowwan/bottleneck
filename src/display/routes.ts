// Route 53 이 어떻게 나누고 있는가 (SPEC-019 "카드와 뜨는 정보"). 카드의 리전마다의 줄 · 나가는 선의 뜨는 정보 · 사용자의 "가는 곳"의 글자. 순수 함수.
// 몫의 규칙은 계산의 것(src/sim/routes.ts)이고 여기서는 글자로 바꾸기만 한다
import { tipWords } from '../language/words/tips'
import { isInRegion, type Architecture } from '../sim/architecture'
import { routeShares } from '../sim/routes'
import type { SimResult } from '../sim/step'
import type { RegionHealth } from '../sim/failover'
import { topologyOf } from '../sim/topology'
import { formatDuration, formatLessThan, formatPercent, perSecond } from './format'
import { locationLabel } from './locations'
import { regionNameOf } from './regionNames'
import { formatAmount } from './tipFormat'

// 정책에 딸린 값
export type RouteValue =
  | { readonly type: 'latency'; readonly text: string | null } // 사용자 위치마다의 지연. 이어진 사용자가 없으면 null
  | { readonly type: 'weighted'; readonly weight: number; readonly share: string }
  | { readonly type: 'failover'; readonly primary: boolean }

// 카드의 줄 하나 = Route 53 에서 나가는 연결 하나. 리전이 하나뿐이어도 이름이 있다
export type RouteRow = { readonly connection: string; readonly name: string; readonly value: RouteValue }

const NBSP = '\u00a0' // 이름과 값이 줄이 바뀌어도 떨어지지 않게

// 이은 차례대로. 값은 정해 둔 것이라 멈춘 동안에도 고치면 바로 바뀐다(가는 양만 도는 계산의 것이다). 리전의 장애와도 무관하다: 모두 건강한 때의 몫을 적는다
export function routeRowsOf(architecture: Architecture, dnsId: string): RouteRow[] {
  const dns = architecture.elements.find(({ id }) => id === dnsId)
  if (dns?.kind !== 'dns') return []
  const { policy } = dns.settings
  const outgoing = topologyOf(architecture).outgoing(dnsId)
  const shares = routeShares(policy, outgoing.map(({ weight, primary }) => ({ latencyMs: 0, weight, primary, healthy: true, shifted: 0 })))
  const valueOf = (index: number): RouteValue => {
    const { id, weight } = outgoing[index]
    switch (policy) {
      case 'latency':
        return { type: policy, text: latencyTextOf(architecture, id) }
      case 'weighted':
        return { type: policy, weight, share: shareText(shares[index]) }
      case 'failover':
        return { type: policy, primary: shares[index] === 1 }
    }
  }
  return outgoing.map(({ id, to }, index) => ({ connection: id, name: receiverRegionOf(architecture, to), value: valueOf(index) }))
}

// 카드의 줄의 지금 가는 양과, 건강하지 않으면 그 리전의 건강함(SPEC-020): "초당 300", "초당 300 · 확인 중 2/3", "초당 0 · 건강하지 않음". 건강하면 적지 않는다
export function routeAmountOf({ elements, connections }: Architecture, result: SimResult, connectionId: string): string {
  const amount = perSecond(formatAmount(result.connections.get(connectionId)?.flow ?? 0))
  const connection = connections.find(({ id }) => id === connectionId)
  const dns = elements.find(({ id }) => id === connection?.from)
  const target = elements.find(({ id }) => id === connection?.to)
  if (dns?.kind !== 'dns' || target === undefined || !isInRegion(target)) return amount
  const health = healthText(result.health.get(dns.id)?.get(target.region), dns.settings.healthCheck.threshold)
  return health === null ? amount : `${amount} · ${health}`
}

function healthText(health: RegionHealth | undefined, threshold: number): string | null {
  switch (health?.kind) {
    case 'checking':
      return tipWords().checking(health.failures, threshold)
    case 'unhealthy':
      return tipWords().unhealthy
    default:
      return null
  }
}

// Route 53 에서 나가는 연결이 가는 리전의 이름. 리전마다 받는 요소의 이름이 같아 선의 뜨는 정보에서 이것으로 가른다. 리전이 하나거나 그 밖의 연결이면 null
export function destinationRegionOf(architecture: Architecture, connectionId: string): string | null {
  const connection = architecture.connections.find(({ id }) => id === connectionId)
  if (connection === undefined || architecture.regions.length < 2 || architecture.elements.find(({ id }) => id === connection.from)?.kind !== 'dns') return null
  return receiverRegionOf(architecture, connection.to)
}

// Route 53 에서 나가는 연결로 가는 사용자마다 한 줄: "한국 사용자 초당 300". 그 밖의 연결이면 빈 목록
export function userLinesOf(architecture: Architecture, result: SimResult, connectionId: string): string[] {
  return result.routes
    .filter(({ connection, ratio }) => connection === connectionId && ratio > 0)
    .map(({ source, flow }) => `${architecture.elements.find(({ id }) => id === source)?.name ?? source} ${perSecond(formatAmount(flow))}`)
}

// 사용자가 가는 곳: "서울 50% · 버지니아 50%". Route 53 을 지나지 않으면 null. Route 53 둘에 이어져 있으면 합쳐서 100% 다
export function destinationsOf(architecture: Architecture, result: SimResult, sourceId: string): string | null {
  const ratios = new Map<string, number>()
  for (const { source, region, ratio } of result.routes) {
    if (source === sourceId && ratio > 0) ratios.set(region, (ratios.get(region) ?? 0) + ratio)
  }
  if (ratios.size === 0) return null
  const total = [...ratios.values()].reduce((sum, ratio) => sum + ratio, 0)
  return architecture.regions
    .flatMap(({ id, code }) => {
      const ratio = ratios.get(id)
      return ratio === undefined ? [] : [`${unbroken(regionNameOf(code))}${NBSP}${shareText(ratio / total)}`]
    })
    .join(' · ')
}

// "한국 같은 곳 · 미국 동부 177ms". 같은 위치의 사용자가 여럿이면 한 번만
function latencyTextOf(architecture: Architecture, connectionId: string): string | null {
  const locations = new Map(architecture.elements.flatMap((element) => (element.kind === 'source' ? [[element.id, locationLabel(element.settings.location)] as const] : [])))
  const parts = topologyOf(architecture)
    .routes.all.filter(({ back }) => back.id === connectionId)
    .map(({ source, latency }) => `${unbroken(locations.get(source) ?? '')}${NBSP}${latency > 0 ? unbroken(formatDuration(latency)) : tipWords().samePlace}`)
  return parts.length === 0 ? null : [...new Set(parts)].join(' · ')
}

function receiverRegionOf({ elements, regions }: Architecture, elementId: string): string {
  const target = elements.find(({ id }) => id === elementId)
  const region = target && isInRegion(target) ? regions.find(({ id }) => id === target.region) : undefined
  return region ? regionNameOf(region.code) : ''
}

// 조금이라도 가면 0% 로 적지 않는다(가중치 1 과 255)
function shareText(share: number): string {
  return share > 0 && Math.round(share * 100) === 0 ? unbroken(formatLessThan('1%')) : formatPercent(share)
}

function unbroken(text: string): string {
  return text.replaceAll(' ', NBSP)
}
