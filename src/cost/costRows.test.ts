// SPEC-013 "내역"의 줄(#278): 계산의 줄 → 그릴 줄
import { describe, expect, it } from 'vitest'
import type { CostLine } from '../sim/cost'
import { createElement } from '../sim/products'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { costOf } from '../sim/cost'
import { createState, readResult } from '../sim/step'
import { SECOND_REGION_ID, twoRegions } from '../test/architectures'
import { costGroupsOf, costRowsOf } from './costRows'

const at = { x: 0, y: 0 }
const ELEMENTS = [
  createElement('alb', { id: 'alb', name: 'ALB', ...at }),
  createElement('eks', { id: 'api', name: 'API 서버', ...at }),
  createElement('rdsLarge', { id: 'db', name: '주문 DB', ...at }),
  createElement('lambda', { id: 'worker', name: '썸네일 만들기', ...at }),
  createElement('sqs', { id: 'queue', name: '큐', ...at }),
]

// 스펙 "내역"의 예시 글자를 내는 줄들
const LINES: readonly CostLine[] = [
  { id: 'alb', unit: 'loadBalancer', hourly: 0.0657, basePrice: 0.0225, lcu: 5.4, requestKilobytes: 10 },
  { id: null, unit: 'cluster', region: FIRST_REGION_ID, hourly: 0.5012, clusterPrice: 0.1, instanceType: 'm7g.large', nodes: 4 },
  { id: 'db', unit: 'instance', hourly: 0.4688, instance: 'db.m7g.xlarge', count: 1 },
  { id: 'worker', unit: 'function', hourly: 0.8064, perSecond: 120, gigabytes: 0.5, seconds: 0.2 },
  { id: 'queue', unit: 'queue', hourly: 1.296, perSecond: 300, requestsPerMessage: 3 },
]

describe('SPEC-013 비용 내역의 줄', () => {
  it('AC-15 AC-16 받은 차례대로 이름 · 제품 · 센 법이 규칙대로다. EKS 는 클러스터 한 줄이다', () => {
    expect(costRowsOf(LINES, ELEMENTS).map(({ name, product, hourly, how }) => [name, product, hourly, how])).toEqual([
      ['ALB', null, 0.0657, '$0.0225 + 지나간 양 5.4 LCU (요청 하나 10KB)'],
      ['EKS 클러스터', null, 0.5012, '클러스터 $0.10 + m7g.large × 4'],
      ['주문 DB', 'RDS 크게', 0.4688, 'db.m7g.xlarge 1대'],
      ['썸네일 만들기', 'Lambda', 0.8064, '초당 120건 · 0.5GB × 0.2초'],
      ['큐', 'SQS', 1.296, '초당 300건 × 3'],
    ])
  })

  it('이름을 바꾼 요소는 바꾼 이름과 제품이 같이 보인다', () => {
    const renamed = [createElement('alb', { id: 'alb', name: '바깥 문', ...at })]
    expect(costRowsOf([LINES[0]], renamed)).toMatchObject([{ name: '바깥 문', product: 'ALB' }])
  })

  it('줄의 id 는 겹치지 않는다. 클러스터 줄의 id 는 요소의 id 와 부딪히지 않는다', () => {
    const elements = [...ELEMENTS, createElement('rdsSmall', { id: 'cluster', name: 'DB 2', ...at })]
    const lines: readonly CostLine[] = [...LINES, { id: 'cluster', unit: 'instance', hourly: 0.102, instance: 'db.t4g.medium', count: 1 }]
    const ids = costRowsOf([...lines, { ...LINES[1], id: null, unit: 'cluster', region: SECOND_REGION_ID, hourly: 0.1, clusterPrice: 0.1, instanceType: 'm7g.large', nodes: 0 }], elements).map(({ id }) => id)
    expect(new Set(ids).size).toBe(lines.length + 1)
  })
})

describe('SPEC-018 리전마다 그리기 — 비용 내역의 묶음', () => {
  const groupsOf = (architecture: Architecture) => costGroupsOf(costOf(architecture, readResult(createState(architecture))).lines, architecture)

  it('AC-19 리전을 만든 차례대로 묶이고, 묶음마다 그 리전의 줄과 합이 있다. 묶음의 합을 더하면 모두의 합이다', () => {
    const two = twoRegions()
    const groups = groupsOf(two)
    expect(groups.map(({ name }) => name)).toEqual(['서울', '버지니아'])
    for (const { rows, hourly } of groups) {
      expect(rows.map(({ name }) => name)).toEqual(['ALB', 'EKS 클러스터', 'DB'])
      expect(hourly).toBeCloseTo(rows.reduce((sum, row) => sum + row.hourly, 0))
    }
    expect(groups.reduce((sum, { hourly }) => sum + hourly, 0)).toBeCloseTo(costOf(two, readResult(createState(two))).hourly)
  })

  it('AC-19 리전이 하나면 묶음이 하나이고 이름이 없다. 값을 세는 요소가 없는 리전은 묶음이 없다', () => {
    const two = twoRegions()
    const seoul = { ...two, regions: two.regions.slice(0, 1), elements: two.elements.filter(({ id }) => id.startsWith('seoul')), connections: [] }
    expect(groupsOf(seoul).map(({ name, rows }) => [name, rows.length])).toEqual([[null, 3]])
    expect(groupsOf({ ...two, elements: two.elements.filter(({ id }) => !id.startsWith('seoul')), connections: [] }).map(({ name }) => name)).toEqual(['버지니아'])
    expect(groupsOf({ ...seoul, elements: [] })).toEqual([])
  })
})
