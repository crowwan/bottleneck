// 요소 하나 → 설정 패널의 줄 (SPEC-003 "설정 패널: 요소" 표, SPEC-006 "노드" 묶음). React 를 모르는 순수 함수.
// 줄은 아키텍처 값(초, 0~1)을 갖고, 화면 단위로 바꾸는 것은 units.ts 가 한다.
// 값을 바꾸면 명령 setSettings 에 넘길 "종류와 설정값 통째로"를 돌려준다(나머지 값은 그대로)
import type { AutoscaleSettings, ComputeSettings, Kind, KindSettings, NodeSettings, SimElement } from '../sim/architecture'
import { isProductId, PRODUCTS, type ProductId } from '../sim/products'
import type { ValueField } from '../sim/validate'
import type { Unit } from './units'

// 숫자 줄 하나. Change 는 값을 바꾸면 돌려주는 것(요소는 종류와 설정값 통째로, 연결은 연결 값 통째로)
export type NumberLine<Change = KindSettings> = {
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

// 작은 제목 아래에 묶이는 줄들(SPEC-006 "노드"). 묶음 안에 묶음은 두지 않는다
export type GroupLine = { readonly type: 'group'; readonly title: string; readonly lines: readonly FieldLine[] }

export type FieldLine = NumberLine | SwitchLine | NoteLine

export type PanelLine = FieldLine | GroupLine

export const SOURCE_NOTE = '초당 요청 수와 모양은 아래 조작 줄에서 바꿉니다'

type NumberLineSpec<Change> = Pick<NumberLine<Change>, 'field' | 'label' | 'unit' | 'value' | 'change'> & {
  slider?: NumberLine['slider']
}

export function numberLine<Change = KindSettings>({ slider = null, ...spec }: NumberLineSpec<Change>): NumberLine<Change> {
  return { type: 'number', slider, ...spec }
}

export function linesOf(element: SimElement): PanelLine[] {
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
      return computeLines(element.settings)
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

type AutoscaleValue = 'min' | 'max' | 'targetUtilization' | 'interval' | 'startupTime'

// 자동 확장을 켜면 더 보이는 다섯 줄의 이름과 단위
const AUTOSCALE_LINES: ReadonlyArray<{ key: AutoscaleValue; label: string; unit: Unit }> = [
  { key: 'min', label: '파드 최소', unit: null },
  { key: 'max', label: '파드 최대', unit: null },
  { key: 'targetUtilization', label: '기준 사용률', unit: '%' },
  { key: 'interval', label: '확인 주기', unit: '초' },
  { key: 'startupTime', label: '파드가 뜨는 시간', unit: '초' },
]

// "노드" 묶음의 네 줄
const NODE_LINES: ReadonlyArray<{ key: 'podsPerNode' | 'min' | 'max' | 'startupTime'; label: string; unit: Unit }> = [
  { key: 'podsPerNode', label: '노드당 파드 수', unit: null },
  { key: 'min', label: '노드 최소', unit: null },
  { key: 'max', label: '노드 최대', unit: null },
  { key: 'startupTime', label: '노드가 뜨는 시간', unit: '초' },
]

type ChangeCompute = (change: Partial<ComputeSettings>) => KindSettings

// 컴퓨트: 개수(슬라이더), 하나당 동시 처리 수, 자기 일 시간, 자동 확장 줄들, "노드" 묶음. 자동 확장도 노드도 없는 제품(Lambda)은 셋만
function computeLines(settings: ComputeSettings): PanelLine[] {
  const compute: ChangeCompute = (change) => ({ kind: 'compute', settings: { ...settings, ...change } })
  return [
    numberLine({ field: 'count', label: '개수', unit: null, slider: 'count', value: settings.count, change: (count) => compute({ count }) }),
    numberLine({ field: 'concurrency', label: '하나당 동시 처리 수', unit: null, value: settings.concurrency, change: (concurrency) => compute({ concurrency }) }),
    numberLine({ field: 'workTime', label: '자기 일 시간', unit: 'ms', value: settings.workTime, change: (workTime) => compute({ workTime }) }),
    ...(settings.autoscale === null ? [] : autoscaleLines(settings.autoscale, compute)),
    ...(settings.nodes === null ? [] : [nodeGroup(settings.nodes, compute)]),
  ]
}

// 자동 확장 켬/끔, 켜면 다섯 줄 더
function autoscaleLines(autoscale: AutoscaleSettings, compute: ChangeCompute): FieldLine[] {
  const withAutoscale = (change: Partial<AutoscaleSettings>) => compute({ autoscale: { ...autoscale, ...change } })
  const toggle: SwitchLine = { type: 'switch', label: '자동 확장', checked: autoscale.enabled, change: (enabled) => withAutoscale({ enabled }) }
  if (!autoscale.enabled) return [toggle]
  return [
    toggle,
    ...AUTOSCALE_LINES.map(({ key, label, unit }) =>
      numberLine({ field: `autoscale.${key}`, label, unit, value: autoscale[key], change: (value) => withAutoscale({ [key]: value }) }),
    ),
  ]
}

// 노드는 자동 확장을 꺼도 있다(파드가 노드에 어떻게 놓였는지는 꺼져 있어도 보인다)
function nodeGroup(nodes: NodeSettings, compute: ChangeCompute): GroupLine {
  return {
    type: 'group',
    title: '노드',
    lines: NODE_LINES.map(({ key, label, unit }) =>
      numberLine({ field: `nodes.${key}`, label, unit, value: nodes[key], change: (value) => compute({ nodes: { ...nodes, [key]: value } }) }),
    ),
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
