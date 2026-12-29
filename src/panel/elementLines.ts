// 요소 하나 → 카드의 "설정" 줄 (SPEC-003 "설정 패널: 요소" 표, SPEC-014 "카드"의 늘 보이는 칸과 접는 묶음). React 를 모르는 순수 함수.
// 줄은 아키텍처 값(초, 0~1)을 갖고, 화면 단위로 바꾸는 것은 units.ts 가 한다.
// 값을 바꾸면 명령 setSettings 에 넘길 "종류와 설정값 통째로"를 돌려준다(나머지 값은 그대로).
// 인스턴스 종류와 "노드 확장" 묶음은 요소가 아니라 클러스터의 것이라(SPEC-010) 클러스터를 고른 카드의 줄(clusterLines)이고, 노드 설정 통째로를 돌려준다(명령 setNodes)
import { nodePriceText, withHourlyPrice } from '../cost/costText'
import { locationLabel } from '../display/locations'
import { K8S_WORDS, type K8sWord } from '../display/k8sWords'
import { formatElapsed, perSecond } from '../display/format'
import { resourceText } from '../display/resourceText'
import type { EditCommand } from '../edit/commands'
import { policyLabel } from '../element/kinds'
import { getLanguage } from '../language/language'
import { panelWords } from '../language/words/panel'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_HEALTH_CHECK, ENTRY_OF_NODE_METHOD, ENTRY_OF_POD_LIFECYCLE, ENTRY_OF_POD_METHOD, ENTRY_OF_READINESS, ENTRY_OF_ROLLOUT, ENTRY_OF_ROUTING_POLICY } from '../learn/entryOf'
import {
  INSTANCE_TYPES,
  NODE_SCALE_METHODS,
  POD_SCALE_METHODS,
  ROUTING_POLICIES,
  SCALE_STEPS,
  USER_LOCATIONS,
  type AutoscaleSettings,
  type ComputeElement,
  type ComputeSettings,
  type DnsSettings,
  type InstanceType,
  type Kind,
  type KindSettings,
  type NodeScaleMethod,
  type NodeSettings,
  type PodRequests,
  type PodScaleMethod,
  type RolloutSettings,
  type SimElement,
} from '../sim/architecture'
import { CHECK_INTERVALS, DNS_TTL, failoverSecondsOf, type HealthCheck } from '../sim/failover'
import { INSTANCES } from '../sim/instances'
import { isDeployment, isProductId, productNameOf, PRODUCTS, type ProductId } from '../sim/products'
import type { ValueField } from '../sim/validate'
import { allocatableText, fitText, instanceLabel } from './sizingText'
import { summaryNumber, type Unit } from './units'

// 숫자 줄 하나. Change 는 값을 바꾸면 돌려주는 것(요소는 KindSettings, 클러스터는 노드 설정, 연결은 연결 값 통째로)
export type NumberLine<Change = KindSettings> = {
  readonly type: 'number'
  readonly field: ValueField // 범위를 찾는 값 이름(src/sim/validate.ts)
  readonly label: string
  readonly hint?: string // 레이블이 쿠버네티스의 말이면 그 설명(SPEC-010 AC-33)
  readonly learn?: EntryId // 이 값을 알아보는 항목(준비까지). 있으면 레이블 옆에 단추가 있다(SPEC-022)
  readonly unit: Unit
  // 숫자 칸 위에 슬라이더를 더 두는가: 개수(0 ~ 처음 값의 4배), 비율(0~100%). 없으면 null
  readonly slider: 'count' | 'percent' | null
  readonly value: number // 아키텍처 값
  readonly max?: number // 표의 범위보다 작은 끝. 문서의 다른 값이 정할 때만(장애와 배포의 시작은 시험 길이까지, SPEC-020 · 024)
  change(value: number): Change
}

export type SwitchLine<Change = KindSettings> = {
  readonly type: 'switch'
  readonly label: string
  readonly hint?: string // 레이블에 올리면 뜨는 설명
  readonly checked: boolean
  change(checked: boolean): Change
}

export type NoteLine = { readonly type: 'note'; readonly text: string }

// 고르는 줄 하나(방식·인스턴스 종류·한 번에 늘리기). command 는 고른 값을 넣는 명령, 목록에 없는 값이면 null
export type SelectLine = {
  readonly type: 'select'
  readonly field: ValueField // 받지 않았을 때 알릴 범위의 값 이름
  readonly label: string
  readonly value: string
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>
  readonly learn?: EntryId // 고른 것을 알아보는 항목(확장 방식 · 라우팅 정책). 있으면 레이블 옆에 단추가 있다(SPEC-011)
  command(value: string): EditCommand | null
}

// 접는 묶음의 열쇠(SPEC-014 "카드"의 표). 펼침을 이것으로 기억한다: 글자와 떨어져 있어 언어를 바꿔도 펼친 채다(SPEC-021).
// 'work'(처리)는 종류가 달라도 같은 열쇠라 펼침이 이어진다. 'events'(SPEC-023)는 줄의 묶음이 아니라 EventsGroup 이 쓰고, Deployment · 노드 · 클러스터의 카드가 같이 쓴다
export type GroupKey = 'work' | 'requests' | 'pods' | 'lifecycle' | 'rollout' | 'nodes' | 'check' | 'call' | 'events'

// 접는 묶음(SPEC-008): 접히면 제목과 한 줄 요약. 묶음 안에 묶음은 두지 않는다
export type GroupLine<Change = KindSettings> = {
  readonly type: 'group'
  readonly key: GroupKey
  readonly title: string
  readonly summary: string
  readonly learn?: EntryId // 묶음의 일을 알아보는 항목(상태 확인 · 파드의 한살이 · 배포). 있으면 머리의 오른쪽 끝에 단추가 있다(SPEC-020)
  readonly lines: readonly FieldLine<Change>[]
}

// 배포의 모습(LiveRolloutStatus)과 "지금 배포" 단추(LiveRolloutButton)가 놓이는 자리(SPEC-024). 도는 계산을 읽고 고리를 고치는 것이라 받는 쪽이 그린다
export type RolloutLine = { readonly type: 'rolloutStatus' } | { readonly type: 'rolloutButton' }

export type FieldLine<Change = KindSettings> = NumberLine<Change> | SwitchLine<Change> | SelectLine | NoteLine | RolloutLine

// Route 53 의 리전마다의 줄(SPEC-019)이 놓이는 자리. 가는 양이 도는 계산의 것이라 줄은 받는 쪽이 그린다(LiveRouteRows). 여기서는 다른 줄과의 차례만 정한다
export type RoutesLine = { readonly type: 'routes' }

export type PanelLine<Change = KindSettings> = FieldLine<Change> | GroupLine<Change> | RoutesLine

type NumberLineSpec<Change> = Pick<NumberLine<Change>, 'field' | 'label' | 'hint' | 'learn' | 'unit' | 'value' | 'max' | 'change'> & {
  slider?: NumberLine['slider']
}

export function numberLine<Change = KindSettings>({ slider = null, ...spec }: NumberLineSpec<Change>): NumberLine<Change> {
  return { type: 'number', slider, ...spec }
}

// 제품은 카드가 줄 앞에 그린다. 발생원 · 외부 API · Route 53 은 제품이 하나뿐이라 그 칸이 없다(SPEC-014 표)
export function hasProductField(kind: Kind): boolean {
  return kind !== 'source' && kind !== 'externalApi' && kind !== 'dns'
}

// 묶음 밖의 줄이 늘 보이는 칸이다(제품까지 셋을 넘지 않는다).
// instanceType 은 클러스터의 것이다: Deployment 의 요청량이 노드 하나에 몇 개 놓이는지 말하는 데 쓴다. duration 은 시험 길이다: 배포의 시작의 끝이다
export function linesOf(element: SimElement, instanceType: InstanceType, duration: number): PanelLine[] {
  const words = panelWords()
  switch (element.kind) {
    // 트래픽의 양과 모양은 조작 조각에서 고친다(SPEC-014)
    case 'source':
      return [
        selectLine({
          field: 'requestsPerSecond',
          label: words.location,
          value: element.settings.location,
          values: USER_LOCATIONS,
          nameOf: locationLabel,
          command: (location) => ({ type: 'setSettings', id: element.id, change: { kind: 'source', settings: { ...element.settings, location } } }),
        }),
      ]
    case 'loadBalancer': {
      const { settings } = element
      return [
        numberLine({ field: 'limit', label: words.limitPerSecond, unit: null, value: settings.limit, change: (limit) => ({ kind: 'loadBalancer', settings: { ...settings, limit } }) }),
      ]
    }
    case 'compute':
      return computeLines(element, instanceType, duration)
    case 'queue': {
      const { settings } = element
      return [
        numberLine({ field: 'maxWait', label: words.maxWait, unit: '초', value: settings.maxWait, change: (maxWait) => ({ kind: 'queue', settings: { ...settings, maxWait } }) }),
      ]
    }
    case 'cache': {
      const { settings } = element
      const cache = (change: Partial<typeof settings>): KindSettings => ({ kind: 'cache', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'hitRate', label: words.hitRate, unit: '%', slider: 'percent', value: settings.hitRate, change: (hitRate) => cache({ hitRate }) }),
        workGroup(perSecond(summaryNumber(settings.limit, null)), settings.workTime, [
          numberLine({ field: 'limit', label: words.limitPerSecond, unit: null, value: settings.limit, change: (limit) => cache({ limit }) }),
          workTimeLine(settings.workTime, (workTime) => cache({ workTime })),
        ]),
      ]
    }
    case 'db': {
      const { settings } = element
      const db = (change: Partial<typeof settings>): KindSettings => ({ kind: 'db', settings: { ...settings, ...change } })
      return [
        workGroup(words.concurrencySummary(summaryNumber(settings.concurrency, null)), settings.workTime, [
          numberLine({ field: 'concurrency', label: words.concurrency, unit: null, value: settings.concurrency, change: (concurrency) => db({ concurrency }) }),
          workTimeLine(settings.workTime, (workTime) => db({ workTime })),
        ]),
      ]
    }
    case 'externalApi': {
      const { settings } = element
      const api = (change: Partial<typeof settings>): KindSettings => ({ kind: 'externalApi', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'limitPerMinute', label: words.limitPerMinute, unit: null, value: settings.limitPerMinute, change: (limitPerMinute) => api({ limitPerMinute }) }),
        workGroup(null, settings.workTime, [workTimeLine(settings.workTime, (workTime) => api({ workTime }))]),
      ]
    }
    case 'dns': {
      const { settings } = element
      const dns = (change: Partial<DnsSettings>): KindSettings => ({ kind: 'dns', settings: { ...settings, ...change } })
      return [
        selectLine({
          field: 'weight',
          label: words.policy,
          value: settings.policy,
          values: ROUTING_POLICIES,
          nameOf: (policy) => policyLabel(policy),
          learn: ENTRY_OF_ROUTING_POLICY,
          command: (policy) => ({ type: 'setSettings', id: element.id, change: dns({ policy }) }),
        }),
        { type: 'routes' },
        checkGroup(element.id, settings.healthCheck, (healthCheck) => dns({ healthCheck })),
      ]
    }
  }
}

// 묶음 "상태 확인"(SPEC-020): 켬 · 끔, 켜면 간격과 실패 임계값과 넘어가는 데 걸리는 시간의 식
function checkGroup(id: string, check: HealthCheck, change: (check: HealthCheck) => KindSettings): GroupLine {
  const words = panelWords()
  const group = { type: 'group', key: 'check', title: words.groups.check, learn: ENTRY_OF_HEALTH_CHECK } as const
  const { enabled, interval, threshold } = check
  const judging = words.checkSummary(interval, threshold)
  const toggle: SwitchLine = { type: 'switch', label: words.groups.check, checked: enabled, change: (next) => change({ ...check, enabled: next }) }
  if (!enabled) return { ...group, summary: words.turnedOff, lines: [toggle] }
  const lines: FieldLine[] = [
    toggle,
    {
      type: 'select',
      field: 'healthCheck.threshold', // 간격은 목록에서만 골라 범위가 없다. 자리만 채우는 이름이고 쓰이지 않는다
      label: words.interval,
      value: String(interval),
      options: CHECK_INTERVALS.map((seconds) => ({ value: String(seconds), label: summaryNumber(seconds, '초') })),
      command(text) {
        const picked = CHECK_INTERVALS.find((seconds) => String(seconds) === text)
        return picked === undefined ? null : { type: 'setSettings', id, change: change({ ...check, interval: picked }) }
      },
    },
    numberLine({ field: 'healthCheck.threshold', label: words.threshold, unit: '번', value: threshold, change: (next) => change({ ...check, threshold: next }) }),
    { type: 'note', text: words.failoverTime(failoverSecondsOf(check), judging, DNS_TTL) },
  ]
  return { ...group, summary: judging, lines }
}

function workTimeLine(value: number, change: (workTime: number) => KindSettings): NumberLine {
  return numberLine({ field: 'workTime', label: panelWords().workTime, unit: 'ms', value, change })
}

// 묶음 "처리": 한 번에 얼마나, 한 건에 얼마 동안. 요약은 그 둘("동시 100 · 5ms")
function workGroup(amount: string | null, workTime: number, lines: readonly FieldLine[]): GroupLine {
  return { type: 'group', key: 'work', title: panelWords().groups.work, summary: [amount, summaryNumber(workTime, 'ms')].filter((part) => part !== null).join(' · '), lines }
}

// 쿠버네티스의 말 → 줄의 레이블과 설명
function labelOf({ word, hint }: K8sWord): Pick<NumberLine, 'label' | 'hint'> {
  return { label: word, hint }
}

type AutoscaleValue = 'min' | 'max' | 'targetUtilization' | 'perPod' | 'interval' | 'wakeInterval' | 'scaleDownWait'
type LifecycleValue = 'startupTime' | 'readyTime' | 'terminationTime'
type NodeValue = 'min' | 'max' | 'callInterval' | 'startupTime' | 'emptyWait'

// 글자가 든 표는 부를 때마다 지금 언어로 만든다(SPEC-021)
function autoscaleLines(): { readonly [Key in AutoscaleValue]: Pick<NumberLine, 'label' | 'hint' | 'unit'> } {
  const words = panelWords()
  return {
    min: { ...labelOf(K8S_WORDS.minReplicas), unit: null },
    max: { ...labelOf(K8S_WORDS.maxReplicas), unit: null },
    targetUtilization: { label: words.targetUtilization, unit: '%' },
    perPod: { label: words.perPod, unit: '건' },
    interval: { label: words.checkInterval, unit: '초' },
    wakeInterval: { label: words.wakeInterval, unit: '초' },
    scaleDownWait: { label: words.scaleDownWait, unit: '초' },
  }
}

// 방식마다 보이는 숫자 줄. 그 뒤에 "한 번에 늘리기"와 "줄이기 전 기다림"이 온다
const POD_METHOD_LINES: { readonly [Method in PodScaleMethod]: readonly AutoscaleValue[] } = {
  utilization: ['min', 'max', 'targetUtilization', 'interval'],
  queue: ['min', 'max', 'perPod', 'interval', 'wakeInterval'],
}

function nodeLines(): ReadonlyArray<{ key: NodeValue; label: string; unit: Unit }> {
  const words = panelWords()
  return [
    { key: 'min', label: words.minNodes, unit: null },
    { key: 'max', label: words.maxNodes, unit: null },
    { key: 'callInterval', label: words.callInterval, unit: '초' },
    { key: 'startupTime', label: words.nodeStartup, unit: '초' },
    { key: 'emptyWait', label: words.emptyWait, unit: '초' },
  ]
}

const NODE_METHOD_NAMES: { readonly [Method in NodeScaleMethod]: string } = { karpenter: 'Karpenter', clusterAutoscaler: 'Cluster Autoscaler' }

type ChangeCompute = (change: Partial<ComputeSettings>) => KindSettings

// 컴퓨트: 개수(슬라이더, Deployment 면 replicas), 묶음 "처리" · "요청량" · "파드 확장" · "파드의 한살이" · "배포". Lambda 는 노드에 놓이지 않고 자동 확장이 없어 앞의 둘만
function computeLines(element: ComputeElement, instanceType: InstanceType, duration: number): PanelLine[] {
  const { id, settings } = element
  const words = panelWords()
  const compute: ChangeCompute = (change) => ({ kind: 'compute', settings: { ...settings, ...change } })
  return [
    numberLine({ field: 'count', ...(isDeployment(element) ? labelOf(K8S_WORDS.replicas) : { label: words.count }), unit: null, slider: 'count', value: settings.count, change: (count) => compute({ count }) }),
    workGroup(words.concurrencyEachSummary(summaryNumber(settings.concurrency, null)), settings.workTime, [
      numberLine({ field: 'concurrency', label: words.concurrencyEach, unit: null, value: settings.concurrency, change: (concurrency) => compute({ concurrency }) }),
      workTimeLine(settings.workTime, (workTime) => compute({ workTime })),
    ]),
    ...(isDeployment(element) ? [requestGroup(settings.requests, instanceType, compute)] : []),
    ...(settings.autoscale === null ? [] : [podGroup(id, settings.autoscale, compute), lifecycleGroup(settings.autoscale, compute)]),
    ...(settings.rollout === null ? [] : [rolloutGroup(settings.rollout, duration, compute)]),
  ]
}

// 요청량 두 칸과 그 아래 한 줄(SPEC-012): 이 Deployment 의 파드만 놓을 때 노드 하나에 몇 개인가
function requestGroup(requests: PodRequests, instanceType: InstanceType, compute: ChangeCompute): GroupLine {
  const lines: FieldLine[] = [
    numberLine({ field: 'requests.cpu', ...labelOf(K8S_WORDS.requestsCpu), unit: 'm', value: requests.cpu, change: (cpu) => compute({ requests: { ...requests, cpu } }) }),
    numberLine({ field: 'requests.memory', ...labelOf(K8S_WORDS.requestsMemory), unit: 'Mi', value: requests.memory, change: (memory) => compute({ requests: { ...requests, memory } }) }),
    { type: 'note', text: fitText(instanceType, requests) },
  ]
  return { type: 'group', key: 'requests', title: panelWords().groups.requests, summary: `${resourceText('cpu', requests.cpu)} · ${resourceText('memory', requests.memory)}`, lines }
}

function podGroup(id: string, autoscale: AutoscaleSettings, compute: ChangeCompute): GroupLine {
  return { type: 'group', key: 'pods', title: panelWords().groups.pods, summary: podSummary(autoscale), lines: podLines(id, autoscale, compute) }
}

// 자동 확장 켬/끔, 켜면 방식과 그 방식의 줄
function podLines(id: string, autoscale: AutoscaleSettings, compute: ChangeCompute): FieldLine[] {
  const words = panelWords()
  const names = autoscaleLines()
  const withAutoscale = (change: Partial<AutoscaleSettings>) => compute({ autoscale: { ...autoscale, ...change } })
  const toggle: SwitchLine = { type: 'switch', label: words.autoscaling, checked: autoscale.enabled, change: (enabled) => withAutoscale({ enabled }) }
  if (!autoscale.enabled) return [toggle]
  const number = (key: AutoscaleValue) =>
    numberLine({ field: `autoscale.${key}`, ...names[key], value: autoscale[key], change: (value) => withAutoscale({ [key]: value }) })
  return [
    toggle,
    selectLine({
      field: 'autoscale.min',
      label: words.method,
      value: autoscale.method,
      values: POD_SCALE_METHODS,
      nameOf: (method) => words.podMethods[method],
      learn: ENTRY_OF_POD_METHOD[autoscale.method],
      command: (method) => ({ type: 'setScaleMethod', id, target: 'pods', method }),
    }),
    ...POD_METHOD_LINES[autoscale.method].map(number),
    selectLine({
      field: 'autoscale.min',
      label: words.step,
      value: autoscale.step,
      values: SCALE_STEPS,
      nameOf: (step) => words.steps[step],
      command: (step) => ({ type: 'setSettings', id, change: withAutoscale({ step }) }),
    }),
    number('scaleDownWait'),
  ]
}

// 묶음 "파드의 한살이"(SPEC-022): 자동 확장을 꺼도 있다. 배포는 자동 확장 없이도 파드를 새로 띄운다
function lifecycleGroup(autoscale: AutoscaleSettings, compute: ChangeCompute): GroupLine {
  const words = panelWords()
  const line = (key: LifecycleValue, label: string, more: Pick<NumberLine, 'hint' | 'learn'> = {}) =>
    numberLine({ field: `autoscale.${key}`, label, ...more, unit: '초', value: autoscale[key], change: (value) => compute({ autoscale: { ...autoscale, [key]: value } }) })
  return {
    type: 'group',
    key: 'lifecycle',
    title: words.groups.lifecycle,
    summary: lifecycleSummary(autoscale),
    learn: ENTRY_OF_POD_LIFECYCLE,
    lines: [line('startupTime', words.podStartup), line('readyTime', words.podReady, { hint: words.podReadyHint, learn: ENTRY_OF_READINESS }), line('terminationTime', words.podTermination, { hint: words.podTerminationHint })],
  }
}

// 묶음 "배포"(SPEC-024): maxSurge · maxUnavailable 과 "지금 배포"는 스위치와 상관없이 있다
function rolloutGroup(rollout: RolloutSettings, duration: number, compute: ChangeCompute): GroupLine {
  const words = panelWords()
  const change = (values: Partial<RolloutSettings>) => compute({ rollout: { ...rollout, ...values } })
  const percent = (key: 'maxSurge' | 'maxUnavailable') =>
    numberLine({ field: `rollout.${key}`, ...labelOf(K8S_WORDS[key]), unit: '정수%', value: rollout[key], change: (value) => change({ [key]: value }) })
  return {
    type: 'group',
    key: 'rollout',
    title: words.groups.rollout,
    learn: ENTRY_OF_ROLLOUT,
    summary: rolloutSummary(rollout), // 진행 중에는 받는 쪽이 바꿔 끼운다(LiveRolloutSummary)
    lines: [
      { type: 'rolloutStatus' },
      { type: 'switch', label: words.groups.rollout, hint: words.rolloutHint, checked: rollout.enabled, change: (enabled) => change({ enabled }) },
      ...(rollout.enabled ? [numberLine({ field: 'rollout.start', label: words.rolloutStart, unit: '초', value: rollout.start, max: duration, change: (start) => change({ start }) })] : []),
      percent('maxSurge'),
      percent('maxUnavailable'),
      { type: 'note', text: words.rolloutRestarts },
      { type: 'rolloutButton' },
    ],
  }
}

// 클러스터를 고른 카드의 줄(SPEC-010, SPEC-014): 인스턴스 종류와 그 값의 두 줄, 묶음 "노드 확장". 숫자 줄은 값 하나만 바꾼 노드 설정 통째로를 돌려준다. region: 어느 리전(id)의 클러스터인가(SPEC-018)
export function clusterLines(region: string, nodes: NodeSettings): PanelLine<NodeSettings>[] {
  const words = panelWords()
  return [
    selectLine({
      field: 'nodes.min',
      label: words.instanceType,
      value: nodes.instanceType,
      values: INSTANCE_TYPES,
      nameOf: (instanceType) => withHourlyPrice(instanceLabel(instanceType), INSTANCES[instanceType].hourlyPrice),
      command: (instanceType) => ({ type: 'setInstanceType', region, instanceType }),
    }),
    { type: 'note', text: nodePriceText(INSTANCES[nodes.instanceType].hourlyPrice) },
    { type: 'note', text: allocatableText(nodes.instanceType) },
    {
      type: 'group',
      key: 'nodes',
      title: words.groups.nodes,
      summary: nodeSummary(nodes),
      lines: [
        selectLine({
          field: 'nodes.min',
          label: words.method,
          value: nodes.method,
          values: NODE_SCALE_METHODS,
          nameOf: (method) => NODE_METHOD_NAMES[method],
          learn: ENTRY_OF_NODE_METHOD[nodes.method],
          command: (method) => ({ type: 'setScaleMethod', target: 'nodes', region, method }),
        }),
        ...nodeLines().map(({ key, label, unit }) =>
          numberLine({ field: `nodes.${key}`, label, unit, value: nodes[key], change: (value) => ({ ...nodes, [key]: value }) }),
        ),
      ],
    },
  ]
}

// 접힌 묶음의 한 줄 요약
export function podSummary({ enabled, method, targetUtilization, perPod, interval }: AutoscaleSettings): string {
  const words = panelWords()
  if (!enabled) return words.turnedOff
  const every = summaryNumber(interval, '초')
  return method === 'utilization' ? words.podSummary.utilization(summaryNumber(targetUtilization, '%'), every) : words.podSummary.queue(summaryNumber(perPod, null), every)
}

export function lifecycleSummary({ startupTime, readyTime, terminationTime }: Pick<AutoscaleSettings, LifecycleValue>): string {
  return panelWords().lifecycleSummary(summaryNumber(startupTime + readyTime, '초'), summaryNumber(terminationTime, '초'))
}

export function rolloutSummary({ enabled, start, maxSurge, maxUnavailable }: RolloutSettings): string {
  return [...(enabled ? [formatElapsed(start)] : []), summaryNumber(maxSurge, '정수%'), summaryNumber(maxUnavailable, '정수%')].join(' · ')
}

export function nodeSummary({ method, startupTime }: NodeSettings): string {
  return panelWords().nodeSummary(NODE_METHOD_NAMES[method], summaryNumber(startupTime, '초'))
}

type SelectLineSpec<Value extends string> = {
  field: ValueField
  label: string
  value: Value
  values: readonly Value[]
  nameOf(value: Value): string
  learn?: EntryId
  command(value: Value): EditCommand
}

// 고르는 칸이 돌려준 글자를 목록의 값으로 좁혀 명령을 만든다
function selectLine<Value extends string>({ field, label, value, values, nameOf, learn, command }: SelectLineSpec<Value>): SelectLine {
  return {
    type: 'select',
    field,
    label,
    value,
    options: values.map((candidate) => ({ value: candidate, label: nameOf(candidate) })),
    learn,
    command(text) {
      const picked = values.find((candidate) => candidate === text)
      return picked === undefined ? null : command(picked)
    },
  }
}

export type ProductOption = { readonly value: ProductId; readonly label: string }

// 제품 고르는 칸의 목록: 같은 종류의 제품만, 제품 표의 순서대로
export function productOptions(kind: Kind): ProductOption[] {
  return Object.keys(PRODUCTS)
    .filter(isProductId)
    .filter((id) => PRODUCTS[id].kind === kind)
    .map((id) => ({ value: id, label: productNameOf(id, getLanguage()) }))
}
