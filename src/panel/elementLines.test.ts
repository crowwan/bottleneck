// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { AutoscaleSettings, NodeSettings, SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { DEFAULT_HEALTH_CHECK, type HealthCheck } from '../sim/failover'
import { createElement, DEFAULT_CLUSTER, PRODUCTS } from '../sim/products'
import { clusterLines, linesOf, nodeSummary, podSummary, productOptions, type FieldLine, type GroupLine, type PanelLine } from './elementLines'
import { dns } from '../sim/testing'
import { screenText, unitText } from './units'
import { FIRST_REGION_ID } from '../sim/architecture'

function baseline(id: string): SimElement {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (!element) throw new Error(`기준 예시에 ${id} 가 없다`)
  return element
}

// 줄을 사람이 보는 모양으로: "레이블 값 단위", 켬/끔은 "레이블 켬", 고르는 줄은 "레이블 고른 글자", 설명은 글자 그대로, 묶음은 "[제목]" 다음에 그 안의 줄
function shown<Change>(lines: readonly PanelLine<Change>[]): string[] {
  return lines.flatMap((line) => {
    if (line.type === 'group') return [`[${line.title}]`, ...shown(line.lines)]
    if (line.type === 'note') return line.text
    if (line.type === 'rolloutStatus') return '(배포의 모습)'
    if (line.type === 'rolloutButton') return '(지금 배포)'
    if (line.type === 'routes') return '(리전마다의 줄)'
    if (line.type === 'switch') return `${line.label} ${line.checked ? '켬' : '끔'}`
    if (line.type === 'select') return `${line.label} ${line.options.find((option) => option.value === line.value)?.label}`
    return [line.label, screenText(line.value, line.unit), unitText(line.unit)].filter(Boolean).join(' ')
  })
}

const AUTOSCALE = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 15 }
const NODES = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 }
const REQUEST_LINES = ['[요청량]', 'requests.cpu 450 m', 'requests.memory 1024 Mi', 'm7g.large 하나에 4개 — CPU 가 먼저 찬다']
const LIFECYCLE_LINES = ['[파드의 한살이]', '파드가 뜨는 시간 20 초', '준비까지 10 초', '끝나는 시간 5 초']
const ROLLOUT_LINES = ['[배포]', '(배포의 모습)', '배포 끔', 'maxSurge 25 %', 'maxUnavailable 25 %', '시작을 바꾸면 처음부터 다시 돕니다', '(지금 배포)']
const NODE_LINES = [
  '인스턴스 종류 m7g.large · 2 vCPU · 8 GiB · $0.10',
  '노드 하나에 시간당 $0.10',
  '줄 수 있는 양 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지',
  '[노드 확장]',
  '방식 Karpenter',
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
  region: FIRST_REGION_ID,
  kind: 'compute',
  settings: { count: 16, concurrency: 8, workTime: 0.06, requests: PRODUCTS.eks.settings.requests, autoscale: AUTOSCALE, rollout: PRODUCTS.eks.settings.rollout },
} as const satisfies SimElement

// 클러스터가 기본 인스턴스(m7g.large)일 때의 줄
function linesFor(element: SimElement): PanelLine[] {
  return linesOf(element, 'm7g.large', 300)
}

function groupsOf(element: SimElement): GroupLine[] {
  return linesFor(element).flatMap((line) => (line.type === 'group' ? [line] : []))
}

// 클러스터의 묶음 "노드 확장"
function nodeGroup(): GroupLine<NodeSettings> {
  const group = clusterLines(FIRST_REGION_ID, NODES).find((line) => line.type === 'group')
  if (!group) throw new Error('"노드 확장" 묶음이 없다')
  return group
}

function groupOf(element: SimElement, title: string): GroupLine {
  const group = groupsOf(element).find((candidate) => candidate.title === title)
  if (!group) throw new Error(`"${title}" 묶음이 없다`)
  return group
}

function lineOf(element: SimElement, title: string, label: string): FieldLine {
  const line = groupOf(element, title).lines.find((candidate) => candidate.type !== 'note' && candidate.type !== 'rolloutStatus' && candidate.type !== 'rolloutButton' && candidate.label === label)
  if (!line) throw new Error(`"${label}" 줄이 없다`)
  return line
}

describe('SPEC-003 설정 패널: 요소 — 종류마다의 줄', () => {
  it('AC-15 컴퓨트(EKS)는 replicas·하나당 동시 처리 수·자기 일 시간(ms)·자동 확장 켬/끔. 꺼져 있으면 그 아래 줄이 없다', () => {
    expect(shown(linesFor(baseline('api')))).toEqual(['replicas 16', '[처리]', '하나당 동시 처리 수 8', '자기 일 시간 60 ms', ...REQUEST_LINES, '[파드 확장]', '자동 확장 끔', ...LIFECYCLE_LINES, ...ROLLOUT_LINES])
  })

  it('AC-19 자동 확장을 켜면 방식과 그 방식(사용률 기준)의 줄이 더 있다', () => {
    expect(shown(linesFor(AUTOSCALE_ON))).toEqual([
      'replicas 16',
      '[처리]',
      '하나당 동시 처리 수 8',
      '자기 일 시간 60 ms',
      ...REQUEST_LINES,
      '[파드 확장]',
      '자동 확장 켬',
      '방식 사용률 기준 (HPA)',
      'minReplicas 2',
      'maxReplicas 30',
      '기준 사용률 70 %',
      '확인 주기 15 초',
      '한 번에 늘리기 두 배까지',
      '줄이기 전 기다림 300 초',
      ...LIFECYCLE_LINES,
      ...ROLLOUT_LINES,
    ])
  })

  it('AC-19 자동 확장이 없는 제품(Lambda)은 자동 확장 줄이 없다', () => {
    expect(shown(linesFor(baseline('worker')))).toEqual(['개수 30', '[처리]', '하나당 동시 처리 수 1', '자기 일 시간 0 ms'])
  })

  it('AC-15 로드 밸런서·큐·캐시·DB·외부 API 의 줄과 단위', () => {
    expect(shown(linesFor(baseline('alb')))).toEqual(['초당 한도 5000'])
    expect(shown(linesFor(baseline('queue')))).toEqual(['기다려도 되는 시간 60 초'])
    expect(shown(linesFor(baseline('cache')))).toEqual(['적중률 70 %', '[처리]', '초당 한도 20000', '자기 일 시간 2 ms'])
    expect(shown(linesFor(baseline('db')))).toEqual(['[처리]', '동시 처리 수 8', '자기 일 시간 20 ms'])
    expect(shown(linesFor(baseline('ai')))).toEqual(['분당 한도 1800', '[처리]', '자기 일 시간 2000 ms'])
  })

  it('AC-22 발생원의 줄은 위치뿐이다(SPEC-018. 트래픽은 조작 조각에서)', () => {
    expect(shown(linesFor(baseline('user')))).toEqual(['위치 한국'])
  })

  it('AC-18 슬라이더를 두는 줄은 컴퓨트의 replicas 와 캐시의 적중률뿐이다', () => {
    const sliders = [baseline('api'), baseline('cache'), AUTOSCALE_ON, baseline('db')].flatMap((element) =>
      linesFor(element).flatMap((line) => (line.type === 'number' && line.slider !== null ? [`${line.label}:${line.slider}`] : [])),
    )
    expect(sliders).toEqual(['replicas:count', '적중률:percent', 'replicas:count'])
  })

  it('AC-16 줄의 값을 바꾸면 종류와 설정값을 통째로 돌려준다(나머지 값은 그대로)', () => {
    const [count] = linesFor(baseline('api'))
    const workTime = lineOf(baseline('api'), '처리', '자기 일 시간')
    if (count.type !== 'number' || workTime.type !== 'number') throw new Error('숫자 줄이 아니다')

    expect(count.change(4)).toEqual({ kind: 'compute', settings: { ...baseline('api').settings, count: 4 } })
    expect(workTime.change(0.1)).toEqual({ kind: 'compute', settings: { ...baseline('api').settings, workTime: 0.1 } })
  })

  it('AC-19 자동 확장 켬/끔과 그 안의 값은 autoscale 안만 바꾼다', () => {
    const toggle = lineOf(AUTOSCALE_ON, '파드 확장', '자동 확장')
    const max = lineOf(AUTOSCALE_ON, '파드 확장', 'maxReplicas')
    if (toggle.type !== 'switch' || max.type !== 'number') throw new Error('자동 확장 줄이 없다')

    expect(toggle.change(false)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, enabled: false } } })
    expect(max.change(40)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, max: 40 } } })
  })
})

describe('SPEC-006 설정 패널의 노드 묶음 — 줄 목록', () => {
  it('AC-31·SPEC-010 AC-34 AC-35 "노드 확장"은 클러스터의 묶음이고, EKS 컴퓨트의 줄에는 없다(자동 확장을 꺼도 켜도)', () => {
    expect(shown(clusterLines(FIRST_REGION_ID, NODES))).toEqual(NODE_LINES)
    for (const element of [baseline('api'), AUTOSCALE_ON]) expect(groupsOf(element).map(({ title }) => title)).toEqual(['처리', '요청량', '파드 확장', '파드의 한살이', '배포'])
  })

  it('AC-31 Lambda 와 컴퓨트가 아닌 요소에는 확장 묶음이 없다. SPEC-014 AC-26 처리가 있는 종류만 묶음 "처리"가 있고 접힌 한 줄이 그 값이다', () => {
    const summaries = ['worker', 'user', 'alb', 'queue', 'cache', 'db', 'ai'].map((id) => groupsOf(baseline(id)).map(({ title, summary }) => `${title}: ${summary}`))
    expect(summaries).toEqual([['처리: 하나당 1건 · 0ms'], [], [], [], ['처리: 초당 20,000 · 2ms'], ['처리: 동시 8 · 20ms'], ['처리: 2,000ms']])
    expect(groupsOf(baseline('api')).map(({ summary }) => summary)).toEqual(['하나당 8건 · 60ms', '450m · 1,024Mi', '꺼짐', '받기까지 30초 · 끝나는 데 5초', '25% · 25%'])
  })

  it('AC-31·SPEC-010 노드 줄의 값을 바꾸면 그 값만 바꾼 클러스터의 노드 설정을 통째로 돌려준다', () => {
    const changes = nodeGroup().lines.flatMap((line) => (line.type === 'number' ? [line.change(7)] : []))

    expect(changes).toEqual(
      [{ min: 7 }, { max: 7 }, { callInterval: 7 }, { startupTime: 7 }, { emptyWait: 7 }].map((change) => ({ ...NODES, ...change })),
    )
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
      'minReplicas 0',
      'maxReplicas 30',
      '파드 하나가 맡을 건수 5 건',
      '확인 주기 15 초',
      '0개에서 깨우는 주기 30 초',
      '한 번에 늘리기 두 배까지',
      '줄이기 전 기다림 300 초',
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

  it('SPEC-022 AC-1 묶음 "파드의 한살이"는 자동 확장을 켜도 꺼도 있고, 줄의 값을 바꾸면 그 값만 바뀐다. 요약은 받기까지와 끝나는 데다', () => {
    for (const element of [baseline('api'), AUTOSCALE_ON]) {
      const group = groupOf(element, '파드의 한살이')
      expect(group).toMatchObject({ key: 'lifecycle', summary: '받기까지 30초 · 끝나는 데 5초' })
      if (element.kind !== 'compute') throw new Error('컴퓨트가 아니다')
      const { autoscale } = element.settings
      expect(group.lines.map((line) => line.type === 'number' && line.change(7))).toEqual(
        [{ startupTime: 7 }, { readyTime: 7 }, { terminationTime: 7 }].map((change) => ({ kind: 'compute', settings: { ...element.settings, autoscale: { ...autoscale, ...change } } })),
      )
    }
    expect(groupOf(withPods({ startupTime: 12.5, readyTime: 0, terminationTime: 0 }), '파드의 한살이').summary).toBe('받기까지 12.5초 · 끝나는 데 0초')
  })

  it('AC-14 노드 확장의 요약: 방식의 이름과 노드가 뜨는 시간', () => {
    expect(nodeSummary(NODES)).toBe('Karpenter · 뜨는 데 60초')
    expect(nodeSummary({ ...NODES, method: 'clusterAutoscaler', startupTime: 180 })).toBe('Cluster Autoscaler · 뜨는 데 180초')
    expect(nodeGroup().summary).toBe('Karpenter · 뜨는 데 60초')
  })

  it('AC-15·16 방식을 고르면 방식 바꾸기 명령, 한 번에 늘리기를 고르면 그 값만 바꾼 설정 명령이다. 목록에 없는 값은 명령이 없다', () => {
    const pods = lineOf(AUTOSCALE_ON, '파드 확장', '방식')
    const nodes = nodeGroup().lines[0]
    const step = lineOf(AUTOSCALE_ON, '파드 확장', '한 번에 늘리기')
    if (pods.type !== 'select' || nodes.type !== 'select' || step.type !== 'select') throw new Error('고르는 줄이 아니다')

    expect(pods.command('queue')).toEqual({ type: 'setScaleMethod', id: 'api', target: 'pods', method: 'queue' })
    expect(nodes.command('clusterAutoscaler')).toEqual({ type: 'setScaleMethod', target: 'nodes', region: FIRST_REGION_ID, method: 'clusterAutoscaler' })
    expect(step.options.map((option) => option.label)).toEqual(['하나씩', '두 배까지'])
    expect(step.command('one')).toEqual({
      type: 'setSettings',
      id: 'api',
      change: { kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, step: 'one' } } },
    })
    expect(pods.command('karpenter')).toBeNull()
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
    expect(shown(linesFor(createElement('rdsLarge', { id: 'e1', name: 'RDS 크게', x: 0, y: 0 })))).toEqual(['[처리]', '동시 처리 수 32', '자기 일 시간 20 ms'])
  })
})

describe('SPEC-020 리전 장애 — Route 53 의 카드의 상태 확인', () => {
  const checking = (change: Partial<HealthCheck> = {}) => dns('dns', { policy: 'weighted', healthCheck: { ...DEFAULT_HEALTH_CHECK, ...change } })
  const settingsWith = (change: Partial<HealthCheck>) => ({ kind: 'dns', settings: { policy: 'weighted', healthCheck: { ...DEFAULT_HEALTH_CHECK, ...change } } })

  it('AC-4 SPEC-019 AC-10 정책과 리전마다의 줄 아래에 묶음 "상태 확인"이 있고, 켜져 있으면 간격과 실패 임계값과 넘어가는 데 걸리는 시간의 식이 있다', () => {
    expect(shown(linesFor(checking()))).toEqual(['정책 가중치', '(리전마다의 줄)', '[상태 확인]', '상태 확인 켬', '간격 30초', '실패 임계값 3 번', '넘어가는 데 150초 = 30초 × 3번 + TTL 60초'])
    expect(shown(linesFor(checking({ interval: 10, threshold: 5 }))).at(-1)).toBe('넘어가는 데 110초 = 10초 × 5번 + TTL 60초')
  })

  it('끄면 스위치만 남는다. 접힌 한 줄은 간격과 임계값, 꺼졌으면 "꺼짐"이다', () => {
    expect(shown([groupOf(checking({ enabled: false }), '상태 확인')])).toEqual(['[상태 확인]', '상태 확인 끔'])
    expect(groupOf(checking({ enabled: false }), '상태 확인').summary).toBe('꺼짐')
    expect(groupOf(checking({ interval: 10 }), '상태 확인').summary).toBe('10초 × 3번')
  })

  it('값을 바꾸면 그 값만 바꾼 설정값을 통째로 돌려준다. 정책을 바꿔도 상태 확인은 남는다', () => {
    const element = checking()
    const [toggle, interval, threshold] = ['상태 확인', '간격', '실패 임계값'].map((label) => lineOf(element, '상태 확인', label))
    if (toggle.type !== 'switch' || interval.type !== 'select' || threshold.type !== 'number') throw new Error('상태 확인의 줄이 다르다')
    expect(toggle.change(false)).toEqual(settingsWith({ enabled: false }))
    expect(interval.options.map(({ label }) => label)).toEqual(['30초', '10초'])
    expect(interval.command('10')).toEqual({ type: 'setSettings', id: 'dns', change: settingsWith({ interval: 10 }) })
    expect(interval.command('20')).toBeNull()
    expect(threshold.change(5)).toEqual(settingsWith({ threshold: 5 }))
    const [policy] = linesFor(element)
    expect(policy.type === 'select' && policy.command('failover')).toEqual({ type: 'setSettings', id: 'dns', change: { kind: 'dns', settings: { policy: 'failover', healthCheck: DEFAULT_HEALTH_CHECK } } })
  })
})
