// 종류 규칙 (SPEC-001 "종류 일곱 개"). 동작은 종류가 정하고, 제품은 설정값만 다르다
// 양은 모두 초당, 대기열은 건수, 시간은 초다
import type { Connection, SimElement } from './architecture'
import { sourceRateAt } from './shape'

// 뜬 노드가 빈 채 이만큼 지나면 사라진다(SPEC-006). 설정이 아닌 고정값이다. 줄이기 전 기다림은 확장 방식 설정에서 정한다
export const EMPTY_NODE_SECONDS = 30

// 자기 일 시간. 발생원·로드 밸런서·큐는 자기 일이 없다
export function workTimeOf(element: SimElement): number {
  switch (element.kind) {
    case 'compute':
    case 'cache':
    case 'db':
    case 'externalApi':
      return element.settings.workTime
    case 'source':
    case 'loadBalancer':
    case 'queue':
      return 0
  }
}

// 처리 한도(초당). null 은 "한도 없음"이다: 발생원과 큐, 그리고 한 건에 걸리는 시간이 0 인 컴퓨트·DB
// count 는 컴퓨트의 지금 개수(계산 중의 상태)다. 다른 종류는 쓰지 않는다
export function capacityOf(element: SimElement, serviceTime: number, count: number): number | null {
  switch (element.kind) {
    case 'source':
    case 'queue':
      return null
    case 'loadBalancer':
    case 'cache':
      return element.settings.limit
    case 'compute':
      return perSecond(count * element.settings.concurrency, serviceTime)
    case 'db':
      return perSecond(element.settings.concurrency, serviceTime)
    case 'externalApi':
      return element.settings.limitPerMinute / 60
  }
}

// 동시에 처리하는 수 ÷ 한 건에 걸리는 시간. 0 으로 나누지 않는다
function perSecond(slots: number, serviceTime: number): number | null {
  if (slots === 0) return 0
  if (serviceTime === 0) return null
  return slots / serviceTime
}

export type OutgoingRatio = {
  readonly connection: Connection
  readonly ratio: number // 처리한 한 건 가운데 이 연결로 가는 몫
}

// 나가는 연결마다 처리한 양의 몇 배가 흐르는지
// - 로드 밸런서: 처리한 양을 비율대로 나눈다(비율의 합이 1 이 되게 맞춘다)
// - 캐시: 놓친 것만 흐른다((1 − 적중률) × 비율)
// - 그 밖: 연결마다 따로 비율을 곱한다(한 요청이 캐시도 부르고 큐에도 넣을 수 있다)
export function outgoingRatios(element: SimElement, connections: readonly Connection[]): readonly OutgoingRatio[] {
  switch (element.kind) {
    case 'loadBalancer': {
      const total = connections.reduce((sum, connection) => sum + connection.share, 0)
      return connections.map((connection) => ({ connection, ratio: total > 0 ? connection.share / total : 0 }))
    }
    case 'cache': {
      const missRate = 1 - element.settings.hitRate
      return connections.map((connection) => ({ connection, ratio: missRate * connection.share }))
    }
    default:
      return connections.map((connection) => ({ connection, ratio: connection.share }))
  }
}

export type Inflow = {
  readonly incoming: number // 이번 걸음에 들어오는 양(초당)
  readonly capacity: number | null
  readonly waitLimit: number // 기다림 한계(초)
  readonly queue: number // 앞 걸음 끝의 대기열(건)
  readonly stepSeconds: number
  readonly time: number // 이번 걸음의 시각(초). 발생원이 그 시각의 양을 보낸다
  readonly duration: number // 시험 길이(초)
}

export type Handled = {
  readonly outgoing: number
  readonly queue: number
  readonly rejected: number
  readonly timedOut: number
}

const NOTHING: Handled = { outgoing: 0, queue: 0, rejected: 0, timedOut: 0 }

// 들어온 양을 종류대로 다룬다 (SPEC-001 "한 걸음" 2)
export function handleInflow(element: SimElement, inflow: Inflow): Handled {
  switch (element.kind) {
    case 'source':
      return { ...NOTHING, outgoing: sourceRateAt(element.settings, inflow.duration, inflow.time) }
    case 'queue':
      // 큐에 쌓기와 꺼내기는 꺼내는 요소의 남는 한도에 달려 있어 step.ts 가 한다. 여기서는 다루지 않는다
      return NOTHING
    case 'loadBalancer':
    case 'externalApi':
      return rejectOverflow(inflow)
    case 'compute':
    case 'cache':
    case 'db':
      return waitInLine(inflow)
  }
}

// 대기열이 없는 종류: 처리 한도까지 내보내고 넘치는 양은 거절
function rejectOverflow({ incoming, capacity }: Inflow): Handled {
  if (capacity === null) return { ...NOTHING, outgoing: incoming }
  const outgoing = Math.min(incoming, capacity)
  return { ...NOTHING, outgoing, rejected: incoming - outgoing }
}

// 대기열이 있는 종류: (들어오는 양 + 쌓인 것) 가운데 처리 한도까지 내보내고, 못 나간 것은 대기열에 남는다
// 대기열은 처리 한도 × 기다림 한계까지만 쌓이고 넘치는 양은 타임아웃
function waitInLine({ incoming, capacity, waitLimit, queue, stepSeconds }: Inflow): Handled {
  // 쌓인 것을 이번 걸음 안에 모두 내보낸다고 볼 때의 초당 양
  const demand = incoming + queue / stepSeconds
  if (capacity === null) return { ...NOTHING, outgoing: demand }
  const outgoing = Math.min(demand, capacity)
  const left = (demand - outgoing) * stepSeconds
  const nextQueue = Math.min(left, capacity * waitLimit)
  return { ...NOTHING, outgoing, queue: nextQueue, timedOut: (left - nextQueue) / stepSeconds }
}
