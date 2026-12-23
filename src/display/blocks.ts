// 계산 결과 → 요소 블록의 화면 값 (SPEC-002 "요소 블록에 보이는 값", "상태와 배지")
// src/sim 은 배지 글자를 모른다. 계산의 상태(status·downRole·firstDown)와 큐의 늘어나는 속도, 아키텍처의 연결 방식으로
// 여기서 블록 상태(ElementState)와 배지 글자를 붙인다
import type { ElementBlockProps } from '../element/ElementBlock'
import type { ElementState } from '../element/kinds'
import { connectionMode, type Architecture, type SimElement } from '../sim/architecture'
import type { ElementResult, QueueResult, SimResult } from '../sim/step'
import { formatCount, formatDuration, formatPercent, formatWait } from './format'

// 컴퓨트를 칸으로 그리는 개수의 끝. 넘으면 칸이 너무 가늘어 막대로 그린다(스펙 열린 질문, 카탈로그에서 24·25 를 본다)
export const MAX_CELLS = 24

// 처리 한도가 없는 요소의 사용률 자리
const NO_USAGE = '—'

type BlockContext = {
  readonly result: SimResult
  // 요소마다 꺼내 오는 큐의 id. 비어 있지 않고 들어오는 연결이 모두 꺼내기면 "큐 뒤의 요소"다
  readonly pulledQueues: ReadonlyMap<string, readonly string[]>
}

// 아키텍처의 요소마다 블록 값. 결과에 없는 요소(계산 전)는 들어오는 것이 없는 값으로 본다
export function blocksOf(architecture: Architecture, result: SimResult): Map<string, ElementBlockProps> {
  const context: BlockContext = { result, pulledQueues: pulledQueuesOf(architecture) }
  return new Map(architecture.elements.map((element) => [element.id, blockOf(element, context)] as const))
}

function blockOf(element: SimElement, context: BlockContext): ElementBlockProps {
  const result = context.result.elements.get(element.id) ?? IDLE
  const { name } = element

  switch (element.kind) {
    case 'source':
      return { kind: 'source', name, primary: `초당 ${formatCount(result.outgoing)}` }
    case 'queue': {
      const queue = context.result.queues.get(element.id) ?? EMPTY_QUEUE
      return {
        kind: 'queue',
        name,
        ...stateOf(element, result, context),
        usage: queueUsage(queue, element.settings.maxWait),
        primary: `쌓임 ${formatCount(queue.stored)}`,
        secondary: queueWait(queue),
      }
    }
    case 'compute':
      return {
        kind: 'compute',
        name,
        ...stateOf(element, result, context),
        ...usageOf(result),
        cells: cellsOf(result.count),
        // 응답 시간은 글자("응답") 없이 시간만: "100%"·"응답 113ms" 는 블록 폭을 넘는다
        secondary: hasQueue(result) ? piled(result) : formatDuration(result.responseTime),
      }
    case 'loadBalancer':
      return { kind: element.kind, name, ...stateOf(element, result, context), ...usageOf(result), secondary: `초당 ${formatCount(result.outgoing)}` }
    case 'cache':
      return { kind: element.kind, name, ...stateOf(element, result, context), ...usageOf(result), secondary: `적중 ${formatPercent(element.settings.hitRate)}` }
    case 'db':
      return {
        kind: element.kind,
        name,
        ...stateOf(element, result, context),
        ...usageOf(result),
        secondary: hasQueue(result) ? piled(result) : `초당 ${formatCount(result.incoming)}`,
      }
    case 'externalApi':
      return { kind: element.kind, name, ...stateOf(element, result, context), ...usageOf(result), secondary: `분당 ${formatCount(result.incoming * 60)}` }
  }
}

// 블록 상태와 배지 글자 ("상태와 배지" 표)
// 괜찮음인데 파드가 하나도 없으면 "쉬는 중"(SPEC-008). 들어오는 것이 있으면 무너짐이라 여기 오지 않는다
// 원인인 무너짐: 늘어날 파드·노드가 남아 있으면 "늘리는 중"(SPEC-006). 상태는 무너짐 그대로이고 글자만 다르다
function stateOf(element: SimElement, result: ElementResult, context: BlockContext): { state: ElementState; badge?: string } {
  switch (result.status) {
    case 'ok':
      return isResting(result) ? { state: 'ok', badge: '쉬는 중' } : { state: 'ok' }
    case 'warn':
      return { state: 'warn', badge: warnBadge(element, context) }
    case 'down':
      if (result.downRole?.role === 'follow') return { state: 'follow', badge: '따라 무너짐' }
      if (result.canGrow) return { state: 'down', badge: '늘리는 중' }
      return { state: 'down', badge: context.result.firstDown === element.id ? '먼저 무너짐' : '무너짐' }
  }
}

// 파드가 세 상태(도는 중·뜨는 중·자리 없음) 모두 0 인가. Deployment 가 아닌 요소(Lambda, 다른 종류)는 자리 없는 수가 null 이라 아니다
function isResting({ count, starting, unplaced }: ElementResult): boolean {
  return count === 0 && starting === 0 && unplaced === 0
}

// 아슬아슬의 배지
// - 큐: 쌓인 것이 늘고 있으면 "쌓이는 중", 아니면(빠지는 중이거나 그대로) "밀려 있음"
// - 큐 뒤의 요소(들어오는 연결이 모두 꺼내기)가 가득 참: 꺼내 오는 큐에 쌓인 것이 남아 있으면 "밀림".
//   꺼내는 요소는 남는 한도만큼 다 꺼내 가므로, 꺼낸 뒤에도 남아 있으면 한도가 다 찬 것이다
// - 그 밖: "아슬아슬"
function warnBadge(element: SimElement, context: BlockContext): string {
  if (element.kind === 'queue') {
    return (context.result.queues.get(element.id)?.growth ?? 0) > 0 ? '쌓이는 중' : '밀려 있음'
  }
  const pulled = context.pulledQueues.get(element.id) ?? []
  const full = pulled.some((id) => (context.result.queues.get(id)?.stored ?? 0) > 0)
  return full ? '밀림' : '아슬아슬'
}

// 사용률: 큰 숫자와 게이지. 처리 한도가 없으면 "—" 와 빈 게이지
function usageOf(result: ElementResult): { usage: number | null; primary: string } {
  if (result.utilization === null) return { usage: null, primary: NO_USAGE }
  return { usage: result.utilization, primary: formatPercent(result.utilization) }
}

// 컴퓨트의 칸: 개수가 1~24 면 개수만큼. 0 이거나 24 를 넘으면 막대(undefined)
function cellsOf(count: number | null): number | undefined {
  if (count === null || count < 1 || count > MAX_CELLS) return undefined
  return count
}

// 대기열이 한 건 이상으로 보이면 "쌓임 N". 반올림해 0 이면 쌓인 것이 없는 것으로 본다
function hasQueue(result: ElementResult): boolean {
  return Math.round(result.queue) >= 1
}

function piled(result: ElementResult): string {
  return `쌓임 ${formatCount(result.queue)}`
}

// 큐의 막대 = 대기 시간 ÷ 기다려도 되는 시간. 끝이 없으면(빠져나가는 것이 없음) 꽉 찬다
function queueUsage(queue: QueueResult, maxWait: number): number {
  if (queue.waitTime === null) return 1
  if (maxWait <= 0) return queue.stored > 0 ? 1 : 0
  return queue.waitTime / maxWait
}

// 큐의 보조 숫자: 대기 시간(글자 "대기" 없이 시간만. "쌓임 9,999"·"대기 1.1분" 은 블록 폭을 넘는다).
// 쌓인 것이 없으면 "대기 없음", 쌓였는데 빠져나가는 것이 없으면(끝이 없음) "막힘"
function queueWait(queue: QueueResult): string {
  if (queue.waitTime === null) return '막힘'
  if (queue.stored === 0) return '대기 없음'
  return formatWait(queue.waitTime)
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
  unplaced: null,
  canGrow: false,
  status: 'ok',
  downAt: null,
  downRole: null,
}

const EMPTY_QUEUE: QueueResult = { stored: 0, incoming: 0, outgoing: 0, returned: 0, growth: 0, waitTime: 0 }
