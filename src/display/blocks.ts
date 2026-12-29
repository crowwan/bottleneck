// 계산 결과 → 요소 블록의 화면 값 (SPEC-002 "요소 블록에 보이는 값", "상태와 배지")
// src/sim 은 배지 글자를 모른다. 계산의 상태(status·downRole·firstDown)와 큐의 늘어나는 속도, 아키텍처의 연결 방식으로
// 여기서 블록 상태(ElementState)와 배지 글자를 붙인다
import type { ElementBlockProps } from '../element/ElementBlock'
import type { ElementState } from '../element/kinds'
import { elementWords } from '../language/words/element'
import { rolloutWords } from '../language/words/rollout'
import { connectionMode, emptyDnsOf, isInRegion, type Architecture, type SimElement } from '../sim/architecture'
import type { ElementResult, QueueResult, SimResult } from '../sim/step'
import { formatPercent, formatRate } from './format'

// 컴퓨트를 칸으로 그리는 개수의 끝. 넘으면 칸이 너무 가늘어 막대로 그린다(스펙 열린 질문, 카탈로그에서 24·25 를 본다)
export const MAX_CELLS = 24

// 처리 한도가 없는 요소의 사용률 자리
const NO_USAGE = '—'

type BlockContext = {
  readonly result: SimResult
  // 요소마다 꺼내 오는 큐의 id. 비어 있지 않고 들어오는 연결이 모두 꺼내기면 "큐 뒤의 요소"다
  readonly pulledQueues: ReadonlyMap<string, readonly string[]>
  readonly emptyDns: ReadonlySet<string> // 나가는 연결이 없는 Route 53 의 id
}

// 아키텍처의 요소마다 블록 값. 숫자는 하나, 얼마나 찼는가다(SPEC-016 "블록의 숫자"): 막대와 같은 값이고 발생원은 보내는 양, Route 53 은 지나가는 양이다. 나머지 값은 tips.ts. 결과에 없는 요소(계산 전)는 들어오는 것이 없는 값으로 본다
export function blocksOf(architecture: Architecture, result: SimResult): Map<string, ElementBlockProps> {
  const context: BlockContext = { result, pulledQueues: pulledQueuesOf(architecture), emptyDns: new Set(emptyDnsOf(architecture).map(({ id }) => id)) }
  return new Map(architecture.elements.map((element) => [element.id, blockOf(element, context)] as const))
}

function blockOf(element: SimElement, context: BlockContext): ElementBlockProps {
  const result = context.result.elements.get(element.id) ?? IDLE
  const { name } = element
  // 멈춘 리전의 요소(SPEC-020): 재는 값이 없다. 0% 로 적으면 한가한 것으로 읽힌다
  if (isStopped(element, context.result)) return { kind: element.kind, name, state: 'ok', outage: true, usage: null, primary: NO_USAGE, cells: cellsOf(result.count) }

  switch (element.kind) {
    case 'source':
      return { kind: 'source', name, primary: formatRate(result.outgoing) }
    case 'dns': {
      const primary = formatRate(result.incoming)
      return context.emptyDns.has(element.id) ? { kind: 'dns', name, state: 'warn', badge: elementWords().badges.unconnected, primary } : { kind: 'dns', name, state: 'ok', primary }
    }
    case 'queue': {
      const queue = context.result.queues.get(element.id) ?? EMPTY_QUEUE
      const usage = queueUsage(queue, element.settings.maxWait)
      return {
        kind: 'queue',
        name,
        ...stateOf(element, result, context),
        usage,
        // 쌓였는데 빠져나가는 것이 없으면(끝이 없음) 올리면 뜨는 정보의 대기 시간처럼 "막힘"
        primary: queue.waitTime === null ? elementWords().stalled : formatPercent(usage),
      }
    }
    case 'compute':
      return {
        kind: 'compute',
        name,
        ...stateOf(element, result, context),
        ...usageOf(result),
        cells: cellsOf(result.count),
      }
    case 'loadBalancer':
    case 'cache':
    case 'db':
    case 'externalApi':
      return { kind: element.kind, name, ...stateOf(element, result, context), ...usageOf(result) }
  }
}

// 리전 장애로 멈춘 요소인가(SPEC-020)
export function isStopped(element: SimElement, { outages }: SimResult): boolean {
  return isInRegion(element) && outages.has(element.region)
}

// 블록 상태와 배지 글자 ("상태와 배지" 표)
// 괜찮음인데 배포가 진행 중이면 "배포 중"(SPEC-024). "쉬는 중"보다 앞선다
// 괜찮음인데 파드가 하나도 없으면 "쉬는 중"(SPEC-008). 들어오는 것이 있으면 무너짐이라 여기 오지 않는다
// 원인인 무너짐: 늘어날 파드·노드가 남아 있으면 "늘리는 중"(SPEC-006). 상태는 무너짐 그대로이고 글자만 다르다
function stateOf(element: SimElement, result: ElementResult, context: BlockContext): { state: ElementState; badge?: string } {
  const { badges, states } = elementWords()
  switch (result.status) {
    case 'ok':
      if (isRollingOut(element.id, context.result)) return { state: 'ok', badge: rolloutWords().rollingOut }
      return isResting(result) ? { state: 'ok', badge: badges.resting } : { state: 'ok' }
    case 'warn':
      return { state: 'warn', badge: warnBadge(element, context) }
    case 'down':
      if (result.downRole?.role === 'follow') return { state: 'follow', badge: states.follow }
      if (result.canGrow) return { state: 'down', badge: badges.scalingUp }
      return { state: 'down', badge: context.result.firstDown === element.id ? badges.firstDown : states.down }
  }
}

// 배포가 진행 중인가. "지금 배포"를 눌러 다음 걸음을 기다리는 동안(멈춘 동안)도 그렇다(SPEC-024)
export function isRollingOut(id: string, { elements, requestedRollouts }: SimResult): boolean {
  return requestedRollouts.has(id) || elements.get(id)?.rollout?.state === 'running'
}

// 파드가 하나도 없는가(replicas 0). Terminating 인 것은 없는 것으로 친다(SPEC-022). Deployment 가 아닌 요소(Lambda, 다른 종류)는 자리 없는 수가 null 이라 아니다
function isResting({ count, starting, notReady, unplaced }: ElementResult): boolean {
  return count === 0 && starting === 0 && notReady === 0 && unplaced === 0
}

// 아슬아슬의 배지
// - 큐: 쌓인 것이 늘고 있으면 "쌓이는 중", 아니면(빠지는 중이거나 그대로) "밀려 있음"
// - 큐 뒤의 요소(들어오는 연결이 모두 꺼내기)가 가득 참: 꺼내 오는 큐에 쌓인 것이 남아 있으면 "밀림".
//   꺼내는 요소는 남는 한도만큼 다 꺼내 가므로, 꺼낸 뒤에도 남아 있으면 한도가 다 찬 것이다
// - 그 밖: "아슬아슬"
function warnBadge(element: SimElement, context: BlockContext): string {
  const { badges, states } = elementWords()
  if (element.kind === 'queue') {
    return (context.result.queues.get(element.id)?.growth ?? 0) > 0 ? badges.queuing : badges.backlogged
  }
  const pulled = context.pulledQueues.get(element.id) ?? []
  const full = pulled.some((id) => (context.result.queues.get(id)?.stored ?? 0) > 0)
  return full ? badges.backlog : states.warn
}

// 사용률: 숫자와 게이지. 처리 한도가 없으면 "—" 와 빈 게이지
function usageOf(result: ElementResult): { usage: number | null; primary: string } {
  if (result.utilization === null) return { usage: null, primary: NO_USAGE }
  return { usage: result.utilization, primary: formatPercent(result.utilization) }
}

// 컴퓨트의 칸: 개수가 1~24 면 개수만큼. 0 이거나 24 를 넘으면 막대(undefined)
function cellsOf(count: number | null): number | undefined {
  if (count === null || count < 1 || count > MAX_CELLS) return undefined
  return count
}

// 큐의 막대와 숫자 = 대기 시간 ÷ 기다려도 되는 시간. 끝이 없으면(빠져나가는 것이 없음) 꽉 찬다
function queueUsage(queue: QueueResult, maxWait: number): number {
  if (queue.waitTime === null) return 1
  if (maxWait <= 0) return queue.stored > 0 ? 1 : 0
  return queue.waitTime / maxWait
}

// 요소마다 꺼내 오는 큐. 들어오는 연결 가운데 꺼내기가 아닌 것이 하나라도 있으면 큐 뒤의 요소가 아니다(빈 목록)
function pulledQueuesOf(architecture: Architecture): Map<string, string[]> {
  const kinds = new Map(architecture.elements.map((element) => [element.id, element.kind] as const))
  const pulled = new Map<string, string[]>()
  for (const element of architecture.elements) {
    const inbound = architecture.connections.filter((connection) => connection.to === element.id)
    const dequeueOnly =
      inbound.length > 0 &&
      inbound.every((connection) => {
        const fromKind = kinds.get(connection.from)
        return fromKind !== undefined && connectionMode(fromKind, element.kind) === 'dequeue'
      })
    if (dequeueOnly) pulled.set(element.id, inbound.map((connection) => connection.from))
  }
  return pulled
}

// 계산 전(결과에 아직 없는) 요소의 값: 흐름이 없고 괜찮음
const IDLE: ElementResult = {
  incoming: 0,
  capacity: null,
  outgoing: 0,
  queue: 0,
  rejected: 0,
  timedOut: 0,
  serviceTime: 0,
  responseTime: 0,
  utilization: null,
  failureRate: 0,
  count: null,
  starting: null,
  notReady: null,
  unplaced: null,
  terminating: null,
  canGrow: false,
  rollout: null,
  status: 'ok',
  downAt: null,
  downRole: null,
}

const EMPTY_QUEUE: QueueResult = { stored: 0, incoming: 0, outgoing: 0, returned: 0, growth: 0, waitTime: 0 }
