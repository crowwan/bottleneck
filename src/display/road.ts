// 계산 결과 → 연결 하나의 길 (SPEC-015 "굵기" · "넘침"). 굵기는 흐르는 양이고, 모든 연결이 같은 자를 쓴다(한 화면 안에서 견준 값이 아니다).
// 굵기를 구하는 곳은 여기 하나다. 길 위에 얹는 것(못 받는 몫의 줄 등)도 이 굵기에서 나눈다
import { regionIdOf, type Architecture } from '../sim/architecture'
import { ownFailureOf } from '../sim/calls'
import type { ConnectionResult, ElementResult, SimResult } from '../sim/step'
import { formatAmount } from './tipFormat'

// 굵기(캔버스의 px) = 2 + 0.3 × √(초당 흐르는 양), 16 까지
const BASE_WIDTH = 2
const WIDTH_PER_SQRT_FLOW = 0.3
export const MAX_ROAD_WIDTH = 16

export type Road = {
  readonly width: number | null // 길의 굵기(캔버스의 px, 소수 첫째 자리까지). 흐르지 않으면 null = 가는 선
  // 멈춘 리전으로 가는 길(SPEC-020): failing 은 가서 모두 실패한다, cut 은 Route 53 이 건강하지 않다고 판정해 보내지 않는다(이때 굵기는 null)
  readonly outage?: 'failing' | 'cut'
  readonly overflow?: Overflow // 넘치는 길에만. 이때 굵기는 흐른 양이 아니라 오려던 양의 것이다
}

export type Overflow = {
  readonly width: number // 빨간 줄의 굵기 = 길의 굵기 × 못 받는 몫
  readonly label?: OverflowText // 한 요소로 들어오는 넘치는 길 가운데 하나에만
}

// 이름표의 두 줄: "초당 500"(길이 여럿이면 "합쳐 초당 3,000") / "한도 400"
export type OverflowText = { readonly amount: string; readonly limit: string }

export const THIN_ROAD: Road = { width: null }

export type RoadEnds = {
  readonly stretch: number // 보내는 요소의 늘림 값: 앞에서 못 보낸 것까지 치면 흐른 양의 몇 배가 오려 했는가(1 이상)
  readonly receiver: Pick<ElementResult, 'incoming' | 'capacity' | 'rejected' | 'timedOut' | 'downRole'>
}

// 길 하나의 굵기와 빨간 줄. 이름표는 같은 요소로 들어오는 길끼리 견줘야 해서 roadsOf 가 붙인다
export function roadOf(connection: ConnectionResult | undefined, ends: RoadEnds | undefined): Road {
  const spill = spillOf(connection, ends)
  const width = roadWidthOf(spill?.wanted ?? connection?.flow ?? 0)
  if (width === null) return THIN_ROAD
  return spill === null ? { width } : { width, overflow: { width: tenths((width * spill.lost) / spill.wanted) } }
}

// 연결마다의 길
export function roadsOf(architecture: Architecture, result: SimResult): Map<string, Road> {
  const endsOf = endsFinder(architecture, result)
  const labels = labelsOf(architecture, result, endsOf)
  return new Map(
    architecture.connections.map(({ id }) => {
      const road = roadOf(result.connections.get(id), endsOf(id))
      const label = labels.get(id)
      const outage = outageOf(architecture, result, id)
      if (outage !== undefined) return [id, { ...road, outage }]
      return [id, road.overflow && label ? { ...road, overflow: { ...road.overflow, label } } : road]
    }),
  )
}

// 멈춘 리전으로 들어가는 길인가. 무엇이 흐르면 가서 실패하는 것이고, 끊긴 것은 Route 53 의 길에만 있다(장애가 끝나도 다시 건강하다고 판정될 때까지)
function outageOf({ elements, connections }: Architecture, result: SimResult, connectionId: string): Road['outage'] {
  const connection = connections.find(({ id }) => id === connectionId)
  const target = elements.find(({ id }) => id === connection?.to)
  const region = target && regionIdOf(target)
  if (!connection || !region) return undefined
  if ((result.connections.get(connectionId)?.flow ?? 0) > 0) return result.outages.has(region) ? 'failing' : undefined
  return result.health.get(connection.from)?.get(region)?.kind === 'unhealthy' ? 'cut' : undefined
}

const OUTAGE_LINES = { failing: '리전 장애 — 가서 모두 실패한다', cut: '건강하지 않다고 판정해 보내지 않는다' } as const

// 그 길에 올리면 뜨는 한 줄. 평소의 길이면 null
export function outageLineOf(architecture: Architecture, result: SimResult, connectionId: string): string | null {
  const outage = outageOf(architecture, result, connectionId)
  return outage === undefined ? null : OUTAGE_LINES[outage]
}

// 연결마다의 양. 길의 굵기가 재는 값이다: 흐른 양, 넘치는 길은 오려던 양
export function amountsOf(architecture: Architecture, result: SimResult): Map<string, number> {
  const endsOf = endsFinder(architecture, result)
  return new Map(
    architecture.connections.map(({ id }) => {
      const connection = result.connections.get(id)
      return [id, spillOf(connection, endsOf(id))?.wanted ?? connection?.flow ?? 0]
    }),
  )
}

// 올리면 뜨는 정보의 한 줄: "초당 500", 넘치면 "초당 500 · 100 은 못 받음"
export function flowLineOf(architecture: Architecture, result: SimResult, connectionId: string): string {
  const connection = result.connections.get(connectionId)
  const spill = spillOf(connection, endsFinder(architecture, result)(connectionId))
  if (spill === null) return `초당 ${formatAmount(connection?.flow ?? 0)}`
  const lost = formatAmount(spill.lost)
  return `초당 ${formatAmount(spill.wanted)} · ${lost} ${topicParticle(lost)} 못 받음`
}

export function sameRoad(a: Road, b: Road): boolean {
  return (
    a.width === b.width &&
    a.outage === b.outage &&
    a.overflow?.width === b.overflow?.width &&
    a.overflow?.label?.amount === b.overflow?.label?.amount &&
    a.overflow?.label?.limit === b.overflow?.label?.limit
  )
}

type Spill = {
  readonly wanted: number // 오려던 양(초당)
  readonly lost: number // 그 가운데 못 받는 양
  readonly limit: number // 받는 요소의 처리 한도
}

// 원인인 요소로 들어가는 호출에서만 센다(SPEC-015 "넘침", design.md 원칙 2). 못 받는 양 =
// 원인을 따라 무너진 앞 요소들이 보내지 못한 양 + 받는 요소가 스스로 떨어뜨린 것 가운데 이 길의 몫.
// 앞의 것이 있는 까닭: 뒤가 차면 앞 요소의 처리 한도가 같이 줄어, 원인은 한도만큼만 받고 넘친 양은 앞에서 떨어진다
function spillOf(connection: ConnectionResult | undefined, ends: RoadEnds | undefined): Spill | null {
  if (connection === undefined || ends === undefined || connection.mode !== 'call') return null
  const { stretch, receiver } = ends
  if (receiver.downRole?.role !== 'cause' || receiver.capacity === null) return null
  const { flow } = connection
  const wanted = flow * stretch
  const lost = wanted - flow + flow * ownFailureOf(receiver.rejected + receiver.timedOut, receiver.incoming)
  // 화면에 0 으로 적힐 만큼 적으면 없는 것이다
  return Math.round(lost * 10) > 0 ? { wanted, lost, limit: receiver.capacity } : null
}

type EndsFinder = (connectionId: string) => RoadEnds | undefined

// 연결의 두 끝. 늘림 값은 원인으로 들어가는 호출에서만 구한다(그 밖의 길은 쓰지 않는다)
function endsFinder(architecture: Architecture, result: SimResult): EndsFinder {
  const connections = new Map(architecture.connections.map((connection) => [connection.id, connection]))
  const stretches = new Map<string, (elementId: string) => number>() // 원인마다
  return (connectionId) => {
    const connection = connections.get(connectionId)
    const receiver = connection && result.elements.get(connection.to)
    if (!connection || !receiver) return undefined
    if (receiver.downRole?.role !== 'cause') return { stretch: 1, receiver }
    const stretchOf = stretches.get(connection.to) ?? stretchFinder(architecture, result, connection.to)
    stretches.set(connection.to, stretchOf)
    return { stretch: stretchOf(connection.from), receiver }
  }
}

// 요소의 늘림 값 = (들어오는 길들의 오려던 양의 합 ÷ 흐른 양의 합) × (이 원인을 따라 무너졌으면 들어온 양 ÷ 처리한 양).
// 큐 너머로는 거슬러 가지 않는다: 큐가 받아 둔 것은 못 받은 것이 아니다. 요소마다 한 번만 구하고, 구하는 중인 요소를 다시 만나면 1 이다
function stretchFinder(architecture: Architecture, result: SimResult, causeId: string): (elementId: string) => number {
  const found = new Map<string, number>()
  function stretchOf(elementId: string): number {
    const known = found.get(elementId)
    if (known !== undefined) return known
    found.set(elementId, 1)
    let flowed = 0
    let wanted = 0
    for (const { id, from, to } of architecture.connections) {
      const connection = result.connections.get(id)
      if (to !== elementId || connection === undefined) continue
      flowed += connection.flow
      wanted += connection.flow * (connection.mode === 'call' ? stretchOf(from) : 1)
    }
    const stretch = (flowed > 0 ? wanted / flowed : 1) * heldBack(result.elements.get(elementId), causeId)
    found.set(elementId, stretch)
    return stretch
  }
  return stretchOf
}

// 원인을 따라 무너진 요소가 처리한 것의 몇 배를 받았는가. 쌓인 것을 비우는 동안에는 들어온 것보다 많이 처리하므로 1 아래로 내리지 않는다.
// 하나도 처리하지 못했으면 나가는 길에 흐르는 것이 없어 늘릴 것도 없다
function heldBack(element: ElementResult | undefined, causeId: string): number {
  if (element?.downRole?.role !== 'follow' || !element.downRole.causes.includes(causeId) || element.outgoing <= 0) return 1
  return Math.max(1, element.incoming / element.outgoing)
}

// 이름표가 붙는 연결과 그 글자. 넘치는 길이 여럿 들어오는 요소에는 오려던 양이 가장 큰 길(같으면 앞의 것) 하나에만,
// 그 요소로 오려던 양을 모두 합쳐 적는다(길마다 적으면 한도보다 적은 양이 넘친다고 읽힌다)
function labelsOf(architecture: Architecture, result: SimResult, endsOf: EndsFinder): Map<string, OverflowText> {
  const labels = new Map<string, OverflowText>()
  for (const { id: receiverId } of architecture.elements) {
    const inbound = architecture.connections
      .filter(({ to }) => to === receiverId)
      .map(({ id }) => ({ id, flow: result.connections.get(id)?.flow ?? 0, spill: spillOf(result.connections.get(id), endsOf(id)) }))
    const spilling = inbound.flatMap(({ id, spill }) => (spill === null ? [] : [{ id, ...spill }]))
    if (spilling.length === 0) continue
    const widest = spilling.reduce((most, road) => (road.wanted > most.wanted ? road : most))
    const total = inbound.reduce((sum, { flow, spill }) => sum + (spill?.wanted ?? flow), 0)
    labels.set(widest.id, {
      amount: spilling.length > 1 ? `합쳐 초당 ${formatAmount(total)}` : `초당 ${formatAmount(widest.wanted)}`,
      limit: `한도 ${formatAmount(widest.limit)}`,
    })
  }
  return labels
}

// 그 양의 굵기. 흐르지 않으면 null = 가는 선
export function roadWidthOf(flow: number): number | null {
  if (!(flow > 0)) return null
  // 눈에 보이지 않는 차이로 선을 다시 그리지 않게 0.1 까지만 둔다
  return tenths(Math.min(MAX_ROAD_WIDTH, BASE_WIDTH + WIDTH_PER_SQRT_FLOW * Math.sqrt(flow)))
}

function tenths(value: number): number {
  return Math.round(value * 10) / 10
}

// 숫자 뒤의 은 · 는: 이 · 사 · 오 · 구로 읽히는 끝자리만 받침이 없다
function topicParticle(amount: string): string {
  return /[2459]$/.test(amount) ? '는' : '은'
}
