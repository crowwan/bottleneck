// 계산 결과 → 연결 하나의 길 (SPEC-015 "굵기" · "넘침"). 굵기는 흐르는 양이고, 모든 연결이 같은 자를 쓴다(한 화면 안에서 견준 값이 아니다).
// 굵기를 구하는 곳은 여기 하나다. 길 위에 얹는 것(못 받는 몫의 줄 등)도 이 굵기에서 나눈다
import type { Connection } from '../sim/architecture'
import { ownFailureOf } from '../sim/calls'
import type { ConnectionResult, ElementResult, SimResult } from '../sim/step'
import { formatAmount } from './tipFormat'

// 굵기(캔버스의 px) = 2 + 0.3 × √(초당 흐르는 양), 16 까지
const BASE_WIDTH = 2
const WIDTH_PER_SQRT_FLOW = 0.3
export const MAX_ROAD_WIDTH = 16

export type Road = {
  readonly width: number | null // 길의 굵기(캔버스의 px, 소수 첫째 자리까지). 흐르지 않으면 null = 가는 선
  readonly overflow?: Overflow // 넘치는 길에만. 이때 굵기는 흐른 양이 아니라 오려던 양의 것이다
}

export type Overflow = {
  readonly width: number // 빨간 줄의 굵기 = 길의 굵기 × 못 받는 몫
  readonly label: string // "초당 500 · 한도 400"
}

export const THIN_ROAD: Road = { width: null }

// 연결의 두 끝: 보내는 요소와 받는 요소의 결과
export type RoadEnds = {
  readonly sender: Pick<ElementResult, 'incoming' | 'outgoing' | 'downRole'>
  readonly receiver: Pick<ElementResult, 'incoming' | 'capacity' | 'rejected' | 'timedOut' | 'downRole'>
  readonly receiverId: string
}

export function endsOf({ from, to }: Pick<Connection, 'from' | 'to'>, result: SimResult): RoadEnds | undefined {
  const sender = result.elements.get(from)
  const receiver = result.elements.get(to)
  return sender && receiver && { sender, receiver, receiverId: to }
}

export function roadOf(connection: ConnectionResult | undefined, ends: RoadEnds | undefined): Road {
  const spill = spillOf(connection, ends)
  const width = widthOf(spill?.wanted ?? connection?.flow ?? 0)
  if (width === null) return THIN_ROAD
  if (spill === null) return { width }
  // 줄이 바뀌는 곳은 가운뎃점 뒤 하나다(두 줄)
  const label = `초당${NBSP}${formatAmount(spill.wanted)}${NBSP}· 한도${NBSP}${formatAmount(spill.limit)}`
  return { width, overflow: { width: tenths((width * spill.lost) / spill.wanted), label } }
}

// 올리면 뜨는 정보의 한 줄: "초당 500", 넘치면 "초당 500 · 100 은 못 받음"
export function flowLineOf(connection: ConnectionResult | undefined, ends: RoadEnds | undefined): string {
  const spill = spillOf(connection, ends)
  if (spill === null) return `초당 ${formatAmount(connection?.flow ?? 0)}`
  const lost = formatAmount(spill.lost)
  return `초당 ${formatAmount(spill.wanted)} · ${lost} ${topicParticle(lost)} 못 받음`
}

export function sameRoad(a: Road, b: Road): boolean {
  return a.width === b.width && a.overflow?.width === b.overflow?.width && a.overflow?.label === b.overflow?.label
}

const NBSP = '\u00a0'

type Spill = {
  readonly wanted: number // 오려던 양(초당)
  readonly lost: number // 그 가운데 못 받는 양
  readonly limit: number // 받는 요소의 처리 한도
}

// 원인인 요소로 들어가는 호출에서만 센다(SPEC-015 "넘침", design.md 원칙 2). 못 받는 양 =
// 그 요소를 따라 무너진 바로 앞 요소가 보내지 못한 양 + 받는 요소가 스스로 떨어뜨린 것 가운데 이 길의 몫.
// 앞의 것이 있는 까닭: 뒤가 차면 앞 요소의 처리 한도가 같이 줄어, 원인은 한도만큼만 받고 넘친 양은 앞에서 떨어진다
function spillOf(connection: ConnectionResult | undefined, ends: RoadEnds | undefined): Spill | null {
  if (connection === undefined || ends === undefined || connection.mode !== 'call') return null
  const { sender, receiver, receiverId } = ends
  if (receiver.downRole?.role !== 'cause' || receiver.capacity === null) return null
  const { flow } = connection
  const held = sender.downRole?.role === 'follow' && sender.downRole.causes.includes(receiverId) && sender.outgoing > 0
  // 앞 요소가 쌓인 것을 비우는 동안에는 들어온 것보다 많이 보낸다. 오려던 양은 흐른 양보다 적지 않다
  const wanted = held ? flow * Math.max(1, sender.incoming / sender.outgoing) : flow
  const lost = wanted - flow + flow * ownFailureOf(receiver.rejected + receiver.timedOut, receiver.incoming)
  // 화면에 0 으로 적힐 만큼 적으면 없는 것이다
  return Math.round(lost * 10) > 0 ? { wanted, lost, limit: receiver.capacity } : null
}

function widthOf(flow: number): number | null {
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
