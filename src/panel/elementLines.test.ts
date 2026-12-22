// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, PRODUCTS } from '../sim/products'
import { linesOf, productOptions, type PanelLine } from './elementLines'
import { screenText } from './units'

function baseline(id: string): SimElement {
  const element = BASELINE_ARCHITECTURE.elements.find((candidate) => candidate.id === id)
  if (!element) throw new Error(`기준 예시에 ${id} 가 없다`)
  return element
}

// 줄을 사람이 보는 모양으로: "레이블 값 단위", 켬/끔은 "레이블 켬", 설명은 글자 그대로, 묶음은 "[제목]" 다음에 그 안의 줄
function shown(lines: readonly PanelLine[]): string[] {
  return lines.flatMap((line) => {
    if (line.type === 'group') return [`[${line.title}]`, ...shown(line.lines)]
    if (line.type === 'note') return line.text
    if (line.type === 'switch') return `${line.label} ${line.checked ? '켬' : '끔'}`
    return [line.label, screenText(line.value, line.unit), line.unit].filter(Boolean).join(' ')
  })
}

const AUTOSCALE = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 15, startupTime: 30 }
const NODES = { ...PRODUCTS.eks.settings.nodes, podsPerNode: 4, min: 1, max: 10, startupTime: 60 }
const NODE_LINES = ['[노드]', '노드당 파드 수 4', '노드 최소 1', '노드 최대 10', '노드가 뜨는 시간 60 초']
const AUTOSCALE_ON = {
  id: 'api',
  product: 'eks',
  name: 'API 서버',
  x: 0,
  y: 0,
  kind: 'compute',
  settings: { count: 16, concurrency: 8, workTime: 0.06, autoscale: AUTOSCALE, nodes: NODES },
} as const satisfies SimElement

describe('SPEC-003 설정 패널: 요소 — 종류마다의 줄', () => {
  it('AC-15 컴퓨트(EKS)는 개수·하나당 동시 처리 수·자기 일 시간(ms)·자동 확장 켬/끔. 꺼져 있으면 다섯 줄이 없다', () => {
    expect(shown(linesOf(baseline('api')))).toEqual(['개수 16', '하나당 동시 처리 수 8', '자기 일 시간 60 ms', '자동 확장 끔', ...NODE_LINES])
  })

  it('AC-19 자동 확장을 켜면 파드 최소·파드 최대·기준 사용률(%)·확인 주기(초)·파드가 뜨는 시간(초) 다섯 줄이 더 있다', () => {
    expect(shown(linesOf(AUTOSCALE_ON))).toEqual([
      '개수 16',
      '하나당 동시 처리 수 8',
      '자기 일 시간 60 ms',
      '자동 확장 켬',
      '파드 최소 2',
      '파드 최대 30',
      '기준 사용률 70 %',
      '확인 주기 15 초',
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
    const lines = linesOf(AUTOSCALE_ON)
    const toggle = lines.find((line) => line.type === 'switch')
    const max = lines.find((line) => line.type === 'number' && line.field === 'autoscale.max')
    if (toggle?.type !== 'switch' || max?.type !== 'number') throw new Error('자동 확장 줄이 없다')

    expect(toggle.change(false)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, enabled: false } } })
    expect(max.change(40)).toEqual({ kind: 'compute', settings: { ...AUTOSCALE_ON.settings, autoscale: { ...AUTOSCALE, max: 40 } } })
  })
})

describe('SPEC-006 설정 패널의 노드 묶음 — 줄 목록', () => {
  const groupsOf = (element: SimElement) => linesOf(element).flatMap((line) => (line.type === 'group' ? [line] : []))

  it('AC-31 EKS 컴퓨트의 줄 목록 끝에 "노드" 묶음 네 줄이 있다(자동 확장을 꺼도 켜도)', () => {
    for (const element of [baseline('api'), AUTOSCALE_ON]) {
      expect(linesOf(element).at(-1)).toMatchObject({ type: 'group', title: '노드' })
      expect(shown(groupsOf(element))).toEqual(NODE_LINES)
    }
  })

  it('AC-31 Lambda 와 컴퓨트가 아닌 요소에는 묶음이 없다', () => {
    for (const id of ['worker', 'user', 'alb', 'queue', 'cache', 'db', 'ai']) expect(groupsOf(baseline(id))).toEqual([])
  })

  it('AC-31 노드 줄의 값을 바꾸면 nodes 안의 그 값만 바꾼 설정값을 통째로 돌려준다', () => {
    const changes = groupsOf(AUTOSCALE_ON).flatMap((group) => group.lines.map((line) => (line.type === 'number' ? line.change(7) : null)))

    expect(changes).toEqual(
      [{ podsPerNode: 7 }, { min: 7 }, { max: 7 }, { startupTime: 7 }].map((change) => ({
        kind: 'compute',
        settings: { ...AUTOSCALE_ON.settings, nodes: { ...NODES, ...change } },
      })),
    )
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
