// 계산 결과 → 올리면 뜨는 정보의 내용 (SPEC-002 "올리면 뜨는 정보"의 값 목록 표)
// 이름, "종류 · 제품 · 주요 설정" 한 줄, 값 목록([이름, 값]). 상태와 배지 글자는 블록 값(blocks.ts)의 것을 그대로 쓴다.
// 블록의 숫자는 하나(얼마나 찼나)라 나머지 값은 모두 여기에 이름과 함께 있다(SPEC-016)
import type { ElementBlockProps } from '../element/ElementBlock'
import { outageLabel, policyLabel, type ElementState } from '../element/kinds'
import { getLanguage } from '../language/language'
import { clusterWords } from '../language/words/cluster'
import { elementWords } from '../language/words/element'
import { rolloutWords } from '../language/words/rollout'
import { tipWords } from '../language/words/tips'
import type { Architecture, SimElement } from '../sim/architecture'
import type { ClusterResult } from '../sim/cluster'
import { productNameOf } from '../sim/products'
import type { ElementResult, QueueResult, SimResult } from '../sim/step'
import { isStopped } from './blocks'
import { formatDuration, formatErrorRate, formatPercent, formatWait, perSecond } from './format'
import { K8S_WORDS, kindWordOf } from './k8sWords'
import { locationLabel } from './locations'
import { updatedText } from './rolloutText'
import { destinationsOf } from './routes'
import { formatAmount, formatUsage, formatWhole } from './tipFormat'

export type TipRow = readonly [string, string]

export type TipText = {
  readonly name: string
  readonly description: string // 종류 · 제품 · 주요 설정
  readonly rows: readonly TipRow[]
}

// ElementTip 이 받는 값: 내용 + 블록과 같은 상태·배지 글자
export type Tip = TipText & { readonly state: ElementState; readonly badge?: string }

// 내용에 그 요소 블록의 상태·배지 글자를 붙인다. 배지의 기준은 blocks.ts 하나다
export function withBlockState(text: TipText, block: ElementBlockProps): Tip {
  return block.kind === 'source' ? { ...text, state: 'ok' } : { ...text, state: block.state, badge: block.badge }
}

const NOW_VALUES = 3

// 카드의 "지금" 구역(SPEC-014 · 016): 값 목록에서 위의 셋과, 따라 무너졌으면 원인 한 줄.
// 블록에 있는 사용률과, 있다가 없어져 아래 칸의 자리를 옮기는 거절은 뺀다. 쌓임과 바로 뒤의 시간(응답 시간 · 대기 시간)은
// 한 줄이다: 둘 다 블록에서 빠진 값인데 줄을 더하면 높이 720 에서 첫 설정 칸이 스크롤 뒤로 밀린다
export function nowRowsOf(rows: readonly TipRow[]): readonly TipRow[] {
  const words = tipWords()
  const values = rows.filter(([term]) => term !== words.cause && term !== words.usage && term !== words.rejected)
  const piledAt = values.findIndex(([term]) => term === words.piled)
  if (piledAt >= 0) {
    const [[piledTerm, piled], [timeTerm, time]] = values.slice(piledAt, piledAt + 2)
    values.splice(piledAt, 2, [`${piledTerm} · ${timeTerm}`, `${piled} · ${time}`])
  }
  return [...values.slice(0, NOW_VALUES), ...rows.filter(([term]) => term === words.cause)]
}

const NBSP = '\u00a0'

// 요소 하나의 내용. 아키텍처에 없는 요소는 null(뜨지 않는다)
export function tipOf(architecture: Architecture, result: SimResult, elementId: string): TipText | null {
  const element = architecture.elements.find((candidate) => candidate.id === elementId)
  if (!element) return null
  const values = result.elements.get(elementId) ?? IDLE
  return {
    name: element.name,
    description: [kindWordOf(element).word, productNameOf(element.product, getLanguage()), mainSetting(element)]
      .filter((part) => part !== null)
      .join(' · '),
    rows: [...(isStopped(element, result) ? stoppedRows(rowsOf(element, values, result)) : rowsOf(element, values, result)), ...destinationRows(architecture, result, elementId), ...causeRows(values, architecture)],
  }
}

// 멈춘 리전의 요소(SPEC-020): 왜 비었는지가 먼저다. 블록처럼 사용률은 적지 않는다
function stoppedRows(rows: readonly TipRow[]): TipRow[] {
  const words = tipWords()
  return [[outageLabel(), words.allFail], ...rows.filter(([term]) => term !== words.usage)]
}

// 종류마다 값 목록 (표의 순서 그대로)
function rowsOf(element: SimElement, values: ElementResult, result: SimResult): TipRow[] {
  const words = tipWords()
  switch (element.kind) {
    case 'source': {
      const source = result.sources.get(element.id)
      return [
        [words.outgoing, rateOf(values.outgoing)],
        [words.responseTime, formatDuration(source?.responseTime ?? 0)],
        [words.errorRate, formatErrorRate(source?.errorRate ?? 0)],
        [words.location, locationLabel(element.settings.location)],
      ]
    }
    case 'dns':
      return [[words.passing, rateOf(values.incoming)]]
    case 'loadBalancer':
      return [...loadRows(values), ...when(values.rejected, [words.rejected, rateOf(values.rejected)])]
    case 'compute':
      return [
        ...loadRows(values),
        [words.piled, words.requests(formatWhole(values.queue))],
        [words.responseTime, formatDuration(values.responseTime)],
        ...when(values.timedOut, [words.timeouts, rateOf(values.timedOut)]),
        ...podRows(values, result.clusters.get(element.region)),
        ...(values.rollout?.state === 'running' ? [[rolloutWords().rollingOut, updatedText(values.rollout)] as const] : []),
      ]
    case 'queue': {
      const queue = result.queues.get(element.id) ?? EMPTY_QUEUE
      return [
        [words.incoming, rateOf(queue.incoming)],
        [words.dequeued, rateOf(queue.outgoing)],
        [words.piled, words.requests(formatWhole(queue.stored))],
        [words.waitTime, waitOf(queue)],
        [words.maxWait, formatDuration(element.settings.maxWait)],
      ]
    }
    case 'cache':
      return [...loadRows(values), [words.hitRate, formatPercent(element.settings.hitRate)]]
    case 'db':
      return [...loadRows(values), [words.piled, words.requests(formatWhole(values.queue))], [words.responseTime, formatDuration(values.responseTime)]]
    case 'externalApi':
      return [
        [words.incoming, perMinute(values.incoming)],
        [words.limit, values.capacity === null ? words.none : perMinute(values.capacity)],
        [words.usage, usageOf(values)],
        ...when(values.rejected, [words.rejected, perMinute(values.rejected)]),
      ]
  }
}

// 한도가 있는 종류의 앞 세 줄: 들어오는 양, 처리 한도, 사용률
function loadRows(values: ElementResult): TipRow[] {
  const words = tipWords()
  return [
    [words.incoming, rateOf(values.incoming)],
    [words.capacity, values.capacity === null ? words.none : rateOf(values.capacity)],
    [words.usage, usageOf(values)],
  ]
}

// Route 53 에 이어진 사용자: 어느 리전으로 얼마나 가는가(SPEC-019)
function destinationRows(architecture: Architecture, result: SimResult, elementId: string): TipRow[] {
  const destinations = destinationsOf(architecture, result, elementId)
  return destinations === null ? [] : [[tipWords().destinations, destinations]]
}

// 따라 무너진 요소: 끝에 "원인"(기대는 요소 가운데 무너진 원인들의 이름)
function causeRows(values: ElementResult, architecture: Architecture): TipRow[] {
  if (values.downRole?.role !== 'follow') return []
  const names = values.downRole.causes.map(
    (id) => architecture.elements.find((element) => element.id === id)?.name ?? id,
  )
  return [[tipWords().cause, names.join(', ')]]
}

// 한 줄의 셋째 조각. 값 목록에 없는 설정만: 컴퓨트의 개수(자동 확장이면 범위), DB 의 동시 처리 수, Route 53 의 정책
function mainSetting(element: SimElement): string | null {
  const words = tipWords()
  switch (element.kind) {
    case 'compute': {
      const { count, concurrency, autoscale } = element.settings
      if (autoscale?.enabled) return words.podRange(String(autoscale.min), String(autoscale.max))
      // Lambda 는 개수가 곧 동시 실행 수다(개수 × 동시 처리 1). 그 밖(EKS)은 파드 수
      return element.product === 'lambda' ? words.concurrency(String(count * concurrency)) : words.podCount(String(count))
    }
    case 'db':
      return words.concurrency(String(element.settings.concurrency))
    case 'dns':
      return policyLabel(element.settings.policy)
    default:
      return null
  }
}

// 큐의 대기 시간: 쌓인 것이 없으면 "없음", 쌓였는데 빠져나가는 것이 없으면(끝이 없음) "막힘"
function waitOf(queue: QueueResult): string {
  if (queue.waitTime === null) return elementWords().stalled
  if (queue.stored === 0) return tipWords().none
  return formatWait(queue.waitTime)
}

function usageOf(values: ElementResult): string {
  return values.utilization === null ? tipWords().none : formatUsage(values.utilization)
}

// Deployment 의 파드와 클러스터의 노드(SPEC-006 "올리면 뜨는 정보", SPEC-010). 앞의 수는 Ready 인 파드·뜬 노드이고, 나머지 상태는 있는 것만 붙인다
// 클러스터에 없는 컴퓨트(Lambda, 계산 전)는 줄이 없다
function podRows({ count, starting, notReady, unplaced, terminating }: ElementResult, cluster: ClusterResult | undefined): TipRow[] {
  if (unplaced === null || cluster === undefined) return []
  const words = tipWords()
  const upNodes = cluster.nodes.filter(({ up }) => up).length
  return [
    [
      words.pods,
      countsOf(count ?? 0, [K8S_WORDS.containerCreating.word, starting ?? 0], [clusterWords().notReady, notReady ?? 0], [K8S_WORDS.pending.word, unplaced], [K8S_WORDS.terminating.word, terminating ?? 0]),
    ],
    [words.nodes, countsOf(upNodes, [words.starting, cluster.nodes.length - upNodes])],
  ]
}

// 말과 수는 줄이 바뀌어도 떨어지지 않는다(줄이 바뀌지 않는 빈칸): 상태가 여럿이면 값이 두 줄이 된다
function countsOf(ready: number, ...others: ReadonlyArray<readonly [string, number]>): string {
  return [formatWhole(ready), ...others.filter(([, count]) => count > 0).map(([label, count]) => `${label.replaceAll(' ', NBSP)}${NBSP}${formatWhole(count)}`)].join(' · ')
}

// 값이 보일 만큼(소수 한 자리에서 0 이 아님) 있을 때만 그 줄
function when(value: number, row: TipRow): TipRow[] {
  return Math.round(value * 10) > 0 ? [row] : []
}

function rateOf(value: number): string {
  return perSecond(formatAmount(value))
}

function perMinute(value: number): string {
  return tipWords().perMinute(formatAmount(value * 60))
}

// 계산 전(결과에 아직 없는) 요소의 값: 흐름이 없다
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
