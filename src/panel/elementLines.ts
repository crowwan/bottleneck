// 요소 하나 → 카드의 "설정" 줄 (SPEC-003 "설정 패널: 요소" 표, SPEC-014 "카드"의 늘 보이는 칸과 접는 묶음). React 를 모르는 순수 함수.
// 줄은 아키텍처 값(초, 0~1)을 갖고, 화면 단위로 바꾸는 것은 units.ts 가 한다.
// 값을 바꾸면 명령 setSettings 에 넘길 "종류와 설정값 통째로"를 돌려준다(나머지 값은 그대로).
// 인스턴스 종류와 "노드 확장" 묶음은 요소가 아니라 클러스터의 것이라(SPEC-010) 클러스터를 고른 카드의 줄(clusterLines)이고, 노드 설정 통째로를 돌려준다(명령 setNodes)
import { nodePriceText, withHourlyPrice } from '../cost/costText'
import { LOCATION_LABELS } from '../display/locations'
import { K8S_WORDS, type K8sWord } from '../display/k8sWords'
import { resourceText } from '../display/resourceText'
import type { EditCommand } from '../edit/commands'
import { POLICY_LABELS } from '../element/kinds'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_HEALTH_CHECK, ENTRY_OF_NODE_METHOD, ENTRY_OF_POD_METHOD, ENTRY_OF_ROUTING_POLICY } from '../learn/entryOf'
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
  type ScaleStep,
  type SimElement,
} from '../sim/architecture'
import { CHECK_INTERVALS, DNS_TTL, failoverSecondsOf, type HealthCheck } from '../sim/failover'
import { INSTANCES } from '../sim/instances'
import { isDeployment, isProductId, PRODUCTS, type ProductId } from '../sim/products'
import type { ValueField } from '../sim/validate'
import { allocatableText, fitText, instanceLabel } from './sizingText'
import { summaryNumber, type Unit } from './units'

// 숫자 줄 하나. Change 는 값을 바꾸면 돌려주는 것(요소는 KindSettings, 클러스터는 노드 설정, 연결은 연결 값 통째로)
export type NumberLine<Change = KindSettings> = {
  readonly type: 'number'
  readonly field: ValueField // 범위를 찾는 값 이름(src/sim/validate.ts)
  readonly label: string
  readonly hint?: string // 레이블이 쿠버네티스의 말이면 그 설명(SPEC-010 AC-33)
  readonly unit: Unit
  // 숫자 칸 위에 슬라이더를 더 두는가: 개수(0 ~ 처음 값의 4배), 비율(0~100%). 없으면 null
  readonly slider: 'count' | 'percent' | null
  readonly value: number // 아키텍처 값
  readonly max?: number // 표의 범위보다 작은 끝. 문서의 다른 값이 정할 때만(장애의 시작은 시험 길이까지, SPEC-020)
  change(value: number): Change
}

export type SwitchLine<Change = KindSettings> = {
  readonly type: 'switch'
  readonly label: string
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

// 접는 묶음(SPEC-008): 접히면 제목과 한 줄 요약. 묶음 안에 묶음은 두지 않는다
export type GroupLine<Change = KindSettings> = {
  readonly type: 'group'
  readonly title: string
  readonly summary: string
  readonly learn?: EntryId // 묶음의 일을 알아보는 항목(상태 확인). 있으면 머리의 오른쪽 끝에 단추가 있다(SPEC-020)
  readonly lines: readonly FieldLine<Change>[]
}

export type FieldLine<Change = KindSettings> = NumberLine<Change> | SwitchLine<Change> | SelectLine | NoteLine

// Route 53 의 리전마다의 줄(SPEC-019)이 놓이는 자리. 가는 양이 도는 계산의 것이라 줄은 받는 쪽이 그린다(LiveRouteRows). 여기서는 다른 줄과의 차례만 정한다
export type RoutesLine = { readonly type: 'routes' }

export type PanelLine<Change = KindSettings> = FieldLine<Change> | GroupLine<Change> | RoutesLine

// Deployment 의 패널에서 노드 설정이 어디 있는지 알리는 줄과 단추(SPEC-010)
export const NODES_NOTE = '노드 — 클러스터에서 정합니다'
export const CLUSTER_SETTINGS_LABEL = '클러스터 설정'
// 접는 묶음의 제목(SPEC-014 "카드"의 표). "처리"는 종류가 달라도 같은 제목이라 펼침이 이어진다
export const WORK_GROUP_TITLE = '처리'
export const REQUESTS_GROUP_TITLE = '요청량'
export const POD_GROUP_TITLE = '파드 확장'
export const NODE_GROUP_TITLE = '노드 확장'
export const CHECK_GROUP_TITLE = '상태 확인'

type NumberLineSpec<Change> = Pick<NumberLine<Change>, 'field' | 'label' | 'hint' | 'unit' | 'value' | 'change'> & {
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
// instanceType 은 클러스터의 것이다: Deployment 의 요청량이 노드 하나에 몇 개 놓이는지 말하는 데 쓴다
export function linesOf(element: SimElement, instanceType: InstanceType): PanelLine[] {
  switch (element.kind) {
    // 트래픽의 양과 모양은 조작 조각에서 고친다(SPEC-014)
    case 'source':
      return [
        selectLine({
          field: 'requestsPerSecond',
          label: '위치',
          value: element.settings.location,
          values: USER_LOCATIONS,
          nameOf: (location) => LOCATION_LABELS[location],
          command: (location) => ({ type: 'setSettings', id: element.id, change: { kind: 'source', settings: { ...element.settings, location } } }),
        }),
      ]
    case 'loadBalancer': {
      const { settings } = element
      return [
        numberLine({ field: 'limit', label: '초당 한도', unit: null, value: settings.limit, change: (limit) => ({ kind: 'loadBalancer', settings: { ...settings, limit } }) }),
      ]
    }
    case 'compute':
      return computeLines(element, instanceType)
    case 'queue': {
      const { settings } = element
      return [
        numberLine({ field: 'maxWait', label: '기다려도 되는 시간', unit: '초', value: settings.maxWait, change: (maxWait) => ({ kind: 'queue', settings: { ...settings, maxWait } }) }),
      ]
    }
    case 'cache': {
      const { settings } = element
      const cache = (change: Partial<typeof settings>): KindSettings => ({ kind: 'cache', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'hitRate', label: '적중률', unit: '%', slider: 'percent', value: settings.hitRate, change: (hitRate) => cache({ hitRate }) }),
        workGroup(`초당 ${summaryNumber(settings.limit, null)}`, settings.workTime, [
          numberLine({ field: 'limit', label: '초당 한도', unit: null, value: settings.limit, change: (limit) => cache({ limit }) }),
          workTimeLine(settings.workTime, (workTime) => cache({ workTime })),
        ]),
      ]
    }
    case 'db': {
      const { settings } = element
      const db = (change: Partial<typeof settings>): KindSettings => ({ kind: 'db', settings: { ...settings, ...change } })
      return [
        workGroup(`동시 ${summaryNumber(settings.concurrency, null)}`, settings.workTime, [
          numberLine({ field: 'concurrency', label: '동시 처리 수', unit: null, value: settings.concurrency, change: (concurrency) => db({ concurrency }) }),
          workTimeLine(settings.workTime, (workTime) => db({ workTime })),
        ]),
      ]
    }
    case 'externalApi': {
      const { settings } = element
      const api = (change: Partial<typeof settings>): KindSettings => ({ kind: 'externalApi', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'limitPerMinute', label: '분당 한도', unit: null, value: settings.limitPerMinute, change: (limitPerMinute) => api({ limitPerMinute }) }),
        workGroup(null, settings.workTime, [workTimeLine(settings.workTime, (workTime) => api({ workTime }))]),
      ]
    }
    case 'dns': {
      const { settings } = element
      const dns = (change: Partial<DnsSettings>): KindSettings => ({ kind: 'dns', settings: { ...settings, ...change } })
      return [
        selectLine({
          field: 'weight',
          label: '정책',
          value: settings.policy,
          values: ROUTING_POLICIES,
          nameOf: (policy) => POLICY_LABELS[policy],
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
  const { enabled, interval, threshold } = check
  const judging = `${interval}초 × ${threshold}번`
  const toggle: SwitchLine = { type: 'switch', label: CHECK_GROUP_TITLE, checked: enabled, change: (next) => change({ ...check, enabled: next }) }
  if (!enabled) return { type: 'group', title: CHECK_GROUP_TITLE, summary: '꺼짐', learn: ENTRY_OF_HEALTH_CHECK, lines: [toggle] }
  const lines: FieldLine[] = [
    toggle,
    {
      type: 'select',
      field: 'healthCheck.threshold', // 간격은 목록에서만 골라 범위가 없다. 자리만 채우는 이름이고 쓰이지 않는다
      label: '간격',
      value: String(interval),
      options: CHECK_INTERVALS.map((seconds) => ({ value: String(seconds), label: `${seconds}초` })),
      command(text) {
        const picked = CHECK_INTERVALS.find((seconds) => String(seconds) === text)
        return picked === undefined ? null : { type: 'setSettings', id, change: change({ ...check, interval: picked }) }
      },
    },
    numberLine({ field: 'healthCheck.threshold', label: '실패 임계값', unit: '번', value: threshold, change: (next) => change({ ...check, threshold: next }) }),
    { type: 'note', text: `넘어가는 데 ${failoverSecondsOf(check)}초 = ${judging} + TTL ${DNS_TTL}초` },
  ]
  return { type: 'group', title: CHECK_GROUP_TITLE, summary: judging, learn: ENTRY_OF_HEALTH_CHECK, lines }
}

function workTimeLine(value: number, change: (workTime: number) => KindSettings): NumberLine {
  return numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value, change })
}

// 묶음 "처리": 한 번에 얼마나, 한 건에 얼마 동안. 요약은 그 둘("동시 100 · 5ms")
function workGroup(amount: string | null, workTime: number, lines: readonly FieldLine[]): GroupLine {
  return { type: 'group', title: WORK_GROUP_TITLE, summary: [amount, summaryNumber(workTime, 'ms')].filter((part) => part !== null).join(' · '), lines }
}

// 쿠버네티스의 말 → 줄의 레이블과 설명
function labelOf({ word, hint }: K8sWord): Pick<NumberLine, 'label' | 'hint'> {
  return { label: word, hint }
}

type AutoscaleValue = 'min' | 'max' | 'targetUtilization' | 'perPod' | 'interval' | 'wakeInterval' | 'scaleDownWait' | 'startupTime'
type NodeValue = 'min' | 'max' | 'callInterval' | 'startupTime' | 'emptyWait'

const AUTOSCALE_LINES: { readonly [Key in AutoscaleValue]: Pick<NumberLine, 'label' | 'hint' | 'unit'> } = {
  min: { ...labelOf(K8S_WORDS.minReplicas), unit: null },
  max: { ...labelOf(K8S_WORDS.maxReplicas), unit: null },
  targetUtilization: { label: '기준 사용률', unit: '%' },
  perPod: { label: '파드 하나가 맡을 건수', unit: '건' },
  interval: { label: '확인 주기', unit: '초' },
  wakeInterval: { label: '0개에서 깨우는 주기', unit: '초' },
  scaleDownWait: { label: '줄이기 전 기다림', unit: '초' },
  startupTime: { label: '파드가 뜨는 시간', unit: '초' },
}

// 방식마다 보이는 숫자 줄. 그 뒤에 "한 번에 늘리기"와 POD_LAST_LINES 가 온다
const POD_METHOD_LINES: { readonly [Method in PodScaleMethod]: readonly AutoscaleValue[] } = {
  utilization: ['min', 'max', 'targetUtilization', 'interval'],
  queue: ['min', 'max', 'perPod', 'interval', 'wakeInterval'],
}
const POD_LAST_LINES: readonly AutoscaleValue[] = ['scaleDownWait', 'startupTime']

const NODE_LINES: ReadonlyArray<{ key: NodeValue; label: string; unit: Unit }> = [
  { key: 'min', label: '노드 최소', unit: null },
  { key: 'max', label: '노드 최대', unit: null },
  { key: 'callInterval', label: '부르기까지', unit: '초' },
  { key: 'startupTime', label: '노드가 뜨는 시간', unit: '초' },
  { key: 'emptyWait', label: '빈 노드를 지우기까지', unit: '초' },
]

const POD_METHOD_NAMES: { readonly [Method in PodScaleMethod]: string } = { utilization: '사용률 기준 (HPA)', queue: '큐에 쌓인 것 기준 (KEDA)' }
const NODE_METHOD_NAMES: { readonly [Method in NodeScaleMethod]: string } = { karpenter: 'Karpenter', clusterAutoscaler: 'Cluster Autoscaler' }
const STEP_NAMES: { readonly [Step in ScaleStep]: string } = { one: '하나씩', double: '두 배까지' }

type ChangeCompute = (change: Partial<ComputeSettings>) => KindSettings

// 컴퓨트: 개수(슬라이더, Deployment 면 replicas), 묶음 "처리" · "요청량" · "파드 확장". Lambda 는 노드에 놓이지 않고 자동 확장이 없어 앞의 둘만
function computeLines(element: ComputeElement, instanceType: InstanceType): PanelLine[] {
  const { id, settings } = element
  const compute: ChangeCompute = (change) => ({ kind: 'compute', settings: { ...settings, ...change } })
  return [
    numberLine({ field: 'count', ...(isDeployment(element) ? labelOf(K8S_WORDS.replicas) : { label: '개수' }), unit: null, slider: 'count', value: settings.count, change: (count) => compute({ count }) }),
    workGroup(`하나당 ${summaryNumber(settings.concurrency, '건')}`, settings.workTime, [
      numberLine({ field: 'concurrency', label: '하나당 동시 처리 수', unit: null, value: settings.concurrency, change: (concurrency) => compute({ concurrency }) }),
      workTimeLine(settings.workTime, (workTime) => compute({ workTime })),
    ]),
    ...(isDeployment(element) ? [requestGroup(settings.requests, instanceType, compute)] : []),
    ...(settings.autoscale === null ? [] : [podGroup(id, settings.autoscale, compute)]),
  ]
}

// 요청량 두 칸과 그 아래 한 줄(SPEC-012): 이 Deployment 의 파드만 놓을 때 노드 하나에 몇 개인가
function requestGroup(requests: PodRequests, instanceType: InstanceType, compute: ChangeCompute): GroupLine {
  const lines: FieldLine[] = [
    numberLine({ field: 'requests.cpu', ...labelOf(K8S_WORDS.requestsCpu), unit: 'm', value: requests.cpu, change: (cpu) => compute({ requests: { ...requests, cpu } }) }),
    numberLine({ field: 'requests.memory', ...labelOf(K8S_WORDS.requestsMemory), unit: 'Mi', value: requests.memory, change: (memory) => compute({ requests: { ...requests, memory } }) }),
    { type: 'note', text: fitText(instanceType, requests) },
  ]
  return { type: 'group', title: REQUESTS_GROUP_TITLE, summary: `${resourceText('cpu', requests.cpu)} · ${resourceText('memory', requests.memory)}`, lines }
}

function podGroup(id: string, autoscale: AutoscaleSettings, compute: ChangeCompute): GroupLine {
  return { type: 'group', title: POD_GROUP_TITLE, summary: podSummary(autoscale), lines: podLines(id, autoscale, compute) }
}

// 자동 확장 켬/끔, 켜면 방식과 그 방식의 줄
function podLines(id: string, autoscale: AutoscaleSettings, compute: ChangeCompute): FieldLine[] {
  const withAutoscale = (change: Partial<AutoscaleSettings>) => compute({ autoscale: { ...autoscale, ...change } })
  const toggle: SwitchLine = { type: 'switch', label: '자동 확장', checked: autoscale.enabled, change: (enabled) => withAutoscale({ enabled }) }
  if (!autoscale.enabled) return [toggle]
  const number = (key: AutoscaleValue) =>
    numberLine({ field: `autoscale.${key}`, ...AUTOSCALE_LINES[key], value: autoscale[key], change: (value) => withAutoscale({ [key]: value }) })
  return [
    toggle,
    selectLine({
      field: 'autoscale.min',
      label: '방식',
      value: autoscale.method,
      values: POD_SCALE_METHODS,
      nameOf: (method) => POD_METHOD_NAMES[method],
      learn: ENTRY_OF_POD_METHOD[autoscale.method],
      command: (method) => ({ type: 'setScaleMethod', id, target: 'pods', method }),
    }),
    ...POD_METHOD_LINES[autoscale.method].map(number),
    selectLine({
      field: 'autoscale.min',
      label: '한 번에 늘리기',
      value: autoscale.step,
      values: SCALE_STEPS,
      nameOf: (step) => STEP_NAMES[step],
      command: (step) => ({ type: 'setSettings', id, change: withAutoscale({ step }) }),
    }),
    ...POD_LAST_LINES.map(number),
  ]
}

// 클러스터를 고른 카드의 줄(SPEC-010, SPEC-014): 인스턴스 종류와 그 값의 두 줄, 묶음 "노드 확장". 숫자 줄은 값 하나만 바꾼 노드 설정 통째로를 돌려준다. region: 어느 리전(id)의 클러스터인가(SPEC-018)
export function clusterLines(region: string, nodes: NodeSettings): PanelLine<NodeSettings>[] {
  return [
    selectLine({
      field: 'nodes.min',
      label: '인스턴스 종류',
      value: nodes.instanceType,
      values: INSTANCE_TYPES,
      nameOf: (instanceType) => withHourlyPrice(instanceLabel(instanceType), INSTANCES[instanceType].hourlyPrice),
      command: (instanceType) => ({ type: 'setInstanceType', region, instanceType }),
    }),
    { type: 'note', text: nodePriceText(INSTANCES[nodes.instanceType].hourlyPrice) },
    { type: 'note', text: allocatableText(nodes.instanceType) },
    {
      type: 'group',
      title: NODE_GROUP_TITLE,
      summary: nodeSummary(nodes),
      lines: [
        selectLine({
          field: 'nodes.min',
          label: '방식',
          value: nodes.method,
          values: NODE_SCALE_METHODS,
          nameOf: (method) => NODE_METHOD_NAMES[method],
          learn: ENTRY_OF_NODE_METHOD[nodes.method],
          command: (method) => ({ type: 'setScaleMethod', target: 'nodes', region, method }),
        }),
        ...NODE_LINES.map(({ key, label, unit }) =>
          numberLine({ field: `nodes.${key}`, label, unit, value: nodes[key], change: (value) => ({ ...nodes, [key]: value }) }),
        ),
      ],
    },
  ]
}

// 접힌 묶음의 한 줄 요약
export function podSummary({ enabled, method, targetUtilization, perPod, interval }: AutoscaleSettings): string {
  if (!enabled) return '꺼짐'
  const target = method === 'utilization' ? `사용률 ${summaryNumber(targetUtilization, '%')}` : `파드 하나에 ${summaryNumber(perPod, '건')}`
  return `${target} · ${summaryNumber(interval, '초')}마다`
}

export function nodeSummary({ method, startupTime }: NodeSettings): string {
  return `${NODE_METHOD_NAMES[method]} · 뜨는 데 ${summaryNumber(startupTime, '초')}`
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
    .map((id) => ({ value: id, label: PRODUCTS[id].name }))
}
