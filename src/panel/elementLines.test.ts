// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { AutoscaleSettings, SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER, PRODUCTS } from '../sim/products'
import { commandOf, linesOf as linesIn, nodeSummary, podSummary, productOptions, type FieldLine, type GroupLine, type PanelLine } from './elementLines'
import { screenText } from './units'

function baseline(id: string): SimElement {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (!element) throw new Error(`기준 예시에 ${id} 가 없다`)
  return element
}

// 줄을 사람이 보는 모양으로: "레이블 값 단위", 켬/끔은 "레이블 켬", 고르는 줄은 "레이블 고른 글자", 설명은 글자 그대로, 묶음은 "[제목]" 다음에 그 안의 줄
function shown(lines: readonly PanelLine[]): string[] {
  return lines.flatMap((line) => {
    if (line.type === 'group') return [`[${line.title}]`, ...shown(line.lines)]
    if (line.type === 'note') return line.text
    if (line.type === 'switch') return `${line.label} ${line.checked ? '켬' : '끔'}`
    if (line.type === 'select') return `${line.label} ${line.options.find((option) => option.value === line.value)?.label}`
    return [line.label, screenText(line.value, line.unit), line.unit].filter(Boolean).join(' ')
  })
}

const AUTOSCALE = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 15, startupTime: 30 }
const NODES = { ...DEFAULT_CLUSTER.nodes, podsPerNode: 4, min: 1, max: 10, startupTime: 60 }
const NODE_LINES = [
  '[노드 확장]',
  '방식 Karpenter',
  '노드당 파드 수 4',
  '노드 최소 1',
  '노드 최대 10',
  '부르기까지 1 초',
  '노드가 뜨는 시간 60 초',
  '빈 노드를 지우기까지 0 초',
]
const AUTOSCALE_ON = {
  id: 'api',
  product: 'eks',
  name: 'API 서버',
  x: 0,
  y: 0,
  kind: 'compute',
  settings: { count: 16, concurrency: 8, workTime: 0.06, autoscale: AUTOSCALE },
} as const satisfies SimElement

const linesOf = (element: SimElement) => linesIn(element, NODES)

function groupsOf(element: SimElement): GroupLine[] {
  return linesOf(element).flatMap((line) => (line.type === 'group' ? [line] : []))
}

function groupOf(element: SimElement, title: string): GroupLine {
  const group = groupsOf(element).find((candidate) => candidate.title === title)
  if (!group) throw new Error(`"${title}" 묶음이 없다`)
  return group
}

function lineOf(element: SimElement, title: string, label: string): FieldLine {
  const line = groupOf(element, title).lines.find((candidate) => candidate.type !== 'note' && candidate.label === label)
  if (!line) throw new Error(`"${label}" 줄이 없다`)
  return line
}

describe('SPEC-003 설정 패널: 요소 — 종류마다의 줄', () => {
  it('AC-15 컴퓨트(EKS)는 개수·하나당 동시 처리 수·자기 일 시간(ms)·자동 확장 켬/끔. 꺼져 있으면 그 아래 줄이 없다', () => {
    expect(shown(linesOf(baseline('api')))).toEqual(['개수 16', '하나당 동시 처리 수 8', '자기 일 시간 60 ms', '[파드 확장]', '자동 확장 끔', ...NODE_LINES])
  })

  it('AC-19 자동 확장을 켜면 방식과 그 방식(사용률 기준)의 줄이 더 있다', () => {
    expect(shown(linesOf(AUTOSCALE_ON))).toEqual([
      '개수 16',
      '하나당 동시 처리 수 8',
      '자기 일 시간 60 ms',
      '[파드 확장]',
      '자동 확장 켬',
      '방식 사용률 기준 (HPA)',
      '파드 최소 2',
      '파드 최대 30',
      '기준 사용률 70 %',
      '확인 주기 15 초',
      '한 번에 늘리기 두 배까지',
      '줄이기 전 기다림 300 초',
      '파드가 뜨는 시간 30 초',
      ...NODE_LINES,
    ])
  })

  it('AC-19 자동 확장이 없는 제품(Lambda)은 자동 확장 줄이 없다', () => {
    expect(shown(linesOf(baseline('worker')))).toEqual(['개수 30', '하나당 동시 처리 수 1', '자기 일 시간 0 ms'])
  })

  it('AC-15 로드 밸런서·큐·캐시·DB·외부 API 의 줄과 단위', () => {
    expect(shown(linesOf(baseline('alb')))).toEqual(['초당 한도 5000'])
    expect(shown(linesOf(baseline('queue')))).toEqual(['기다려도 되는 시간 60 초'])
    expect(shown(linesOf(baseline('cache')))).toEqual(['초당 한도 20000', '자기 일 시간 2 ms', '적중률 70 %'])
    expect(shown(linesOf(baseline('db')))).toEqual(['동시 처리 수 8', '자기 일 시간 20 ms'])
    expect(shown(linesOf(baseline('ai')))).toEqual(['분당 한도 1800', '자기 일 시간 2000 ms'])
  })

  it('AC-22 발생원은 값 없이 조작 줄을 가리키는 한 줄이다', () => {
    expect(shown(linesOf(baseline('user')))).toEqual(['초당 요청 수와 모양은 아래 조작 줄에서 바꿉니다'])
  })

  it('AC-18 슬라이더를 두는 줄은 컴퓨트의 개수와 캐시의 적중률뿐이다', () => {
    const sliders = [baseline('api'), baseline('cache'), AUTOSCALE_ON, baseline('db')].flatMap((element) =>
      linesOf(element).flatMap((line) => (line.type === 'number' && line.slider !== null ? [`${line.label}:${line.slider}`] : [])),
    )
    expect(sliders).toEqual(['개수:count', '적중률:percent', '개수:count'])
  })

  it('AC-16 줄의 값을 바꾸면 종류와 설정값을 통째로 돌려준다(나머지 값은 그대로)', () => {
    const [count, , workTime] = linesOf(baseline('api'))
    if (count.type !== 'number' || workTime.type !== 'number') throw new Error('숫자 줄이 아니다')

    expect(count.change(4)).toEqual({ kind: 'compute', settings: { ...baseline('api').settings, count: 4 } })
    expect(workTime.change(0.1)).toEqual({ kind: 'compute', settings: { ...baseline('api').settings, workTime: 0.1 } })
  })

  it('AC-19 자동 확장 켬/끔과 그 안의 값은 autoscale 안만 바꾼다', () => {
    const toggle = lineOf(AUTOSCALE_ON, '파드 확장', '자동 확장')
    const max = lineOf(AUTOSCALE_ON, '파드 확장', '파드 최대')
    if (toggle.type !== 'switch' || max.type !== 'number') throw new Error('자동 확장 줄이 없다')

    expect(toggle.change(false)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, enabled: false } } })
    expect(max.change(40)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, max: 40 } } })
  })
})

describe('SPEC-006 설정 패널의 노드 묶음 — 줄 목록', () => {
  it('AC-31 EKS 컴퓨트의 줄 목록 끝에 "노드 확장" 묶음이 있다(자동 확장을 꺼도 켜도)', () => {
    for (const element of [baseline('api'), AUTOSCALE_ON]) {
      expect(linesOf(element).at(-1)).toMatchObject({ type: 'group', title: '노드 확장' })
      expect(shown([groupOf(element, '노드 확장')])).toEqual(NODE_LINES)
    }
  })

  it('AC-31 Lambda 와 컴퓨트가 아닌 요소에는 묶음이 없다', () => {
    for (const id of ['worker', 'user', 'alb', 'queue', 'cache', 'db', 'ai']) expect(groupsOf(baseline(id))).toEqual([])
  })

  it('AC-31·SPEC-010 노드 줄의 값을 바꾸면 그 값만 바꾼 클러스터의 노드 설정을 통째로 돌려주고, 클러스터의 값을 바꾸는 명령이 된다', () => {
    const changes = groupOf(AUTOSCALE_ON, '노드 확장').lines.flatMap((line) => (line.type === 'number' ? [line.change(7)] : []))

    expect(changes).toEqual(
      [{ podsPerNode: 7 }, { min: 7 }, { max: 7 }, { callInterval: 7 }, { startupTime: 7 }, { emptyWait: 7 }].map((change) => ({ nodes: { ...NODES, ...change } })),
    )
    expect(commandOf('api', { nodes: NODES })).toEqual({ type: 'setNodes', nodes: NODES })
    const change = { kind: 'compute', settings: AUTOSCALE_ON.settings } as const
    expect(commandOf('api', change)).toEqual({ type: 'setSettings', id: 'api', change })
  })
})

describe('SPEC-008 설정 패널의 확장 묶음 — 줄 목록', () => {
  const withPods = (change: Partial<AutoscaleSettings>): SimElement => ({
    ...AUTOSCALE_ON,
    settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, ...change } },
  })

  it('AC-15 큐 기준의 줄은 기준 사용률 대신 파드 하나가 맡을 건수가, 확인 주기 다음에 0개에서 깨우는 주기가 있다', () => {
    expect(shown([groupOf(withPods({ method: 'queue', min: 0 }), '파드 확장')])).toEqual([
      '[파드 확장]',
      '자동 확장 켬',
      '방식 큐에 쌓인 것 기준 (KEDA)',
      '파드 최소 0',
      '파드 최대 30',
      '파드 하나가 맡을 건수 5 건',
      '확인 주기 15 초',
      '0개에서 깨우는 주기 30 초',
      '한 번에 늘리기 두 배까지',
      '줄이기 전 기다림 300 초',
      '파드가 뜨는 시간 30 초',
    ])
  })

  it.each<[Partial<AutoscaleSettings>, string]>([
    [{ enabled: false }, '꺼짐'],
    [{ enabled: false, method: 'queue' }, '꺼짐'],
    [{}, '사용률 70% · 15초마다'],
    [{ targetUtilization: 0.335, interval: 2.5 }, '사용률 33.5% · 2.5초마다'],
    [{ method: 'queue' }, '파드 하나에 5건 · 15초마다'],
    [{ method: 'queue', perPod: 10_000, interval: 3600 }, '파드 하나에 10,000건 · 3,600초마다'],
  ])('AC-14 파드 확장의 요약: %o 이면 "%s"', (change, summary) => {
    expect(podSummary({ ...AUTOSCALE, ...change })).toBe(summary)
    expect(groupOf(withPods(change), '파드 확장').summary).toBe(summary)
  })

  it('AC-14 노드 확장의 요약: 방식의 이름과 노드가 뜨는 시간', () => {
    expect(nodeSummary(NODES)).toBe('Karpenter · 뜨는 데 60초')
    expect(nodeSummary({ ...NODES, method: 'clusterAutoscaler', startupTime: 180 })).toBe('Cluster Autoscaler · 뜨는 데 180초')
    expect(groupOf(AUTOSCALE_ON, '노드 확장').summary).toBe('Karpenter · 뜨는 데 60초')
  })

  it('AC-15·16 방식을 고르면 방식 바꾸기 명령, 한 번에 늘리기를 고르면 그 값만 바꾼 설정 명령이다. 목록에 없는 값은 명령이 없다', () => {
    const pods = lineOf(AUTOSCALE_ON, '파드 확장', '방식')
    const nodes = lineOf(AUTOSCALE_ON, '노드 확장', '방식')
    const step = lineOf(AUTOSCALE_ON, '파드 확장', '한 번에 늘리기')
    if (pods.type !== 'select' || nodes.type !== 'select' || step.type !== 'select') throw new Error('고르는 줄이 아니다')

    expect(pods.command('api', 'queue')).toEqual({ type: 'setScaleMethod', id: 'api', target: 'pods', method: 'queue' })
    expect(nodes.command('api', 'clusterAutoscaler')).toEqual({ type: 'setScaleMethod', target: 'nodes', method: 'clusterAutoscaler' })
    expect(step.options.map((option) => option.label)).toEqual(['하나씩', '두 배까지'])
    expect(step.command('api', 'one')).toEqual({
      type: 'setSettings',
      id: 'api',
      change: { kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, step: 'one' } } },
    })
    expect(pods.command('api', 'karpenter')).toBeNull()
  })
})

describe('SPEC-003 설정 패널: 요소 — 제품', () => {
  it('AC-20 같은 종류의 제품만 고를 수 있다', () => {
    expect(productOptions('compute')).toEqual([
      { value: 'eks', label: 'EKS' },
      { value: 'lambda', label: 'Lambda' },
    ])
    expect(productOptions('db').map((option) => option.label)).toEqual(['RDS 작게', 'RDS 보통', 'RDS 크게'])
    expect(productOptions('source')).toEqual([{ value: 'user', label: '사용자' }])
  })

  it('새로 만든 요소(제품 기본값)도 같은 줄을 갖는다', () => {
    expect(shown(linesOf(createElement('rdsLarge', { id: 'e1', name: 'RDS 크게', x: 0, y: 0 })))).toEqual(['동시 처리 수 32', '자기 일 시간 20 ms'])
  })
})
