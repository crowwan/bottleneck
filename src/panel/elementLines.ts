// 요소 하나 → 설정 패널의 줄 (SPEC-003 "설정 패널: 요소" 표, SPEC-008 "파드 확장"·"노드 확장" 묶음). React 를 모르는 순수 함수.
// 줄은 아키텍처 값(초, 0~1)을 갖고, 화면 단위로 바꾸는 것은 units.ts 가 한다.
// 값을 바꾸면 명령 setSettings 에 넘길 "종류와 설정값 통째로"를 돌려준다(나머지 값은 그대로).
// "노드 확장" 묶음의 값은 요소가 아니라 클러스터의 것이라(SPEC-010) 노드 설정 통째로를 돌려준다. 어느 명령인지는 commandOf 가 고른다
import type { EditCommand } from '../edit/commands'
import {
  NODE_SCALE_METHODS,
  POD_SCALE_METHODS,
  SCALE_STEPS,
  type AutoscaleSettings,
  type ComputeSettings,
  type Kind,
  type KindSettings,
  type NodeScaleMethod,
  type NodeSettings,
  type PodScaleMethod,
  type ScaleStep,
  type SimElement,
} from '../sim/architecture'
import { isDeployment, isProductId, PRODUCTS, type ProductId } from '../sim/products'
import type { ValueField } from '../sim/validate'
import { summaryNumber, type Unit } from './units'

// 요소 패널의 줄이 바꾸는 것: 이 요소의 설정값, 또는 클러스터의 노드 설정
export type ElementChange = KindSettings | { readonly nodes: NodeSettings }

export function commandOf(id: string, change: ElementChange): EditCommand {
  return 'nodes' in change ? { type: 'setNodes', nodes: change.nodes } : { type: 'setSettings', id, change }
}

// 숫자 줄 하나. Change 는 값을 바꾸면 돌려주는 것(요소는 ElementChange, 연결은 연결 값 통째로)
export type NumberLine<Change = ElementChange> = {
  readonly type: 'number'
  readonly field: ValueField // 범위를 찾는 값 이름(src/sim/validate.ts)
  readonly label: string
  readonly unit: Unit
  // 숫자 칸 위에 슬라이더를 더 두는가: 개수(0 ~ 처음 값의 4배), 비율(0~100%). 없으면 null
  readonly slider: 'count' | 'percent' | null
  readonly value: number // 아키텍처 값
  change(value: number): Change
}

export type SwitchLine = {
  readonly type: 'switch'
  readonly label: string
  readonly checked: boolean
  change(checked: boolean): KindSettings
}

export type NoteLine = { readonly type: 'note'; readonly text: string }

// 고르는 줄 하나(방식·한 번에 늘리기). command 는 고른 값을 이 요소에 넣는 명령, 목록에 없는 값이면 null
export type SelectLine = {
  readonly type: 'select'
  readonly field: ValueField // 받지 않았을 때 알릴 범위의 값 이름
  readonly label: string
  readonly value: string
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>
  command(id: string, value: string): EditCommand | null
}

// 접는 묶음(SPEC-008): 접히면 제목과 한 줄 요약. 묶음 안에 묶음은 두지 않는다
export type GroupLine = { readonly type: 'group'; readonly title: string; readonly summary: string; readonly lines: readonly FieldLine[] }

export type FieldLine = NumberLine | SwitchLine | SelectLine | NoteLine

export type PanelLine = FieldLine | GroupLine

export const SOURCE_NOTE = '초당 요청 수와 모양은 아래 조작 줄에서 바꿉니다'

type NumberLineSpec<Change> = Pick<NumberLine<Change>, 'field' | 'label' | 'unit' | 'value' | 'change'> & {
  slider?: NumberLine['slider']
}

export function numberLine<Change = ElementChange>({ slider = null, ...spec }: NumberLineSpec<Change>): NumberLine<Change> {
  return { type: 'number', slider, ...spec }
}

// nodes 는 클러스터의 노드 설정. Deployment(EKS)의 줄에만 든다
export function linesOf(element: SimElement, nodes: NodeSettings): PanelLine[] {
  switch (element.kind) {
    case 'source':
      return [{ type: 'note', text: SOURCE_NOTE }]
    case 'loadBalancer': {
      const { settings } = element
      return [
        numberLine({ field: 'limit', label: '초당 한도', unit: null, value: settings.limit, change: (limit) => ({ kind: 'loadBalancer', settings: { ...settings, limit } }) }),
      ]
    }
    case 'compute':
      return computeLines(element.settings, isDeployment(element) ? nodes : null)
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
        numberLine({ field: 'limit', label: '초당 한도', unit: null, value: settings.limit, change: (limit) => cache({ limit }) }),
        numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value: settings.workTime, change: (workTime) => cache({ workTime }) }),
        numberLine({ field: 'hitRate', label: '적중률', unit: '%', slider: 'percent', value: settings.hitRate, change: (hitRate) => cache({ hitRate }) }),
      ]
    }
    case 'db': {
      const { settings } = element
      const db = (change: Partial<typeof settings>): KindSettings => ({ kind: 'db', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'concurrency', label: '동시 처리 수', unit: null, value: settings.concurrency, change: (concurrency) => db({ concurrency }) }),
        numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value: settings.workTime, change: (workTime) => db({ workTime }) }),
      ]
    }
    case 'externalApi': {
      const { settings } = element
      const api = (change: Partial<typeof settings>): KindSettings => ({ kind: 'externalApi', settings: { ...settings, ...change } })
      return [
        numberLine({ field: 'limitPerMinute', label: '분당 한도', unit: null, value: settings.limitPerMinute, change: (limitPerMinute) => api({ limitPerMinute }) }),
        numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value: settings.workTime, change: (workTime) => api({ workTime }) }),
      ]
    }
  }
}

type AutoscaleValue = 'min' | 'max' | 'targetUtilization' | 'perPod' | 'interval' | 'wakeInterval' | 'scaleDownWait' | 'startupTime'
type NodeValue = 'podsPerNode' | 'min' | 'max' | 'callInterval' | 'startupTime' | 'emptyWait'

const AUTOSCALE_LINES: { readonly [Key in AutoscaleValue]: { readonly label: string; readonly unit: Unit } } = {
  min: { label: '파드 최소', unit: null },
  max: { label: '파드 최대', unit: null },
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
  { key: 'podsPerNode', label: '노드당 파드 수', unit: null },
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

// 컴퓨트: 개수(슬라이더), 하나당 동시 처리 수, 자기 일 시간, 묶음 "파드 확장"·"노드 확장". Lambda 는 자동 확장도 노드도 없어(nodes 가 null) 셋만
function computeLines(settings: ComputeSettings, nodes: NodeSettings | null): PanelLine[] {
  const compute: ChangeCompute = (change) => ({ kind: 'compute', settings: { ...settings, ...change } })
  return [
    numberLine({ field: 'count', label: '개수', unit: null, slider: 'count', value: settings.count, change: (count) => compute({ count }) }),
    numberLine({ field: 'concurrency', label: '하나당 동시 처리 수', unit: null, value: settings.concurrency, change: (concurrency) => compute({ concurrency }) }),
    numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value: settings.workTime, change: (workTime) => compute({ workTime }) }),
    ...(settings.autoscale === null ? [] : [podGroup(settings.autoscale, compute)]),
    ...(nodes === null ? [] : [nodeGroup(nodes)]),
  ]
}

function podGroup(autoscale: AutoscaleSettings, compute: ChangeCompute): GroupLine {
  return { type: 'group', title: '파드 확장', summary: podSummary(autoscale), lines: podLines(autoscale, compute) }
}

// 자동 확장 켬/끔, 켜면 방식과 그 방식의 줄
function podLines(autoscale: AutoscaleSettings, compute: ChangeCompute): FieldLine[] {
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
      names: POD_METHOD_NAMES,
      command: (id, method) => ({ type: 'setScaleMethod', id, target: 'pods', method }),
    }),
    ...POD_METHOD_LINES[autoscale.method].map(number),
    selectLine({
      field: 'autoscale.min',
      label: '한 번에 늘리기',
      value: autoscale.step,
      values: SCALE_STEPS,
      names: STEP_NAMES,
      command: (id, step) => ({ type: 'setSettings', id, change: withAutoscale({ step }) }),
    }),
    ...POD_LAST_LINES.map(number),
  ]
}

// 클러스터의 노드 설정이라 어느 Deployment 에서 고쳐도 모두에 보인다. 자동 확장을 꺼도 있다(파드가 노드에 어떻게 놓였는지는 꺼져 있어도 보인다)
function nodeGroup(nodes: NodeSettings): GroupLine {
  return {
    type: 'group',
    title: '노드 확장',
    summary: nodeSummary(nodes),
    lines: [
      selectLine({
        field: 'nodes.min',
        label: '방식',
        value: nodes.method,
        values: NODE_SCALE_METHODS,
        names: NODE_METHOD_NAMES,
        command: (_, method) => ({ type: 'setScaleMethod', target: 'nodes', method }),
      }),
      ...NODE_LINES.map(({ key, label, unit }) =>
        numberLine({ field: `nodes.${key}`, label, unit, value: nodes[key], change: (value) => ({ nodes: { ...nodes, [key]: value } }) }),
      ),
    ],
  }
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
  names: { readonly [Key in Value]: string }
  command(id: string, value: Value): EditCommand
}

// 고르는 칸이 돌려준 글자를 목록의 값으로 좁혀 명령을 만든다
function selectLine<Value extends string>({ field, label, value, values, names, command }: SelectLineSpec<Value>): SelectLine {
  return {
    type: 'select',
    field,
    label,
    value,
    options: values.map((candidate) => ({ value: candidate, label: names[candidate] })),
    command(id, text) {
      const picked = values.find((candidate) => candidate === text)
      return picked === undefined ? null : command(id, picked)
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
