// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture } from '../sim/architecture'
import { createElement, seoulOnly } from '../sim/products'
import { DEFAULT_HEALTH_CHECK, DEFAULT_OUTAGE } from '../sim/failover'
import { dns, nodesOf, withNodes } from '../sim/testing'
import { isTraced, traceBetween, type Snapshot } from './trace'

// 사용자 → 문 → 서버 → DB. 양과 막대는 테스트가 손으로 준다
type Lines = Readonly<Record<string, readonly [from: string, to: string, amount: number]>>

function snapshot(lines: Lines, usages: Readonly<Record<string, number | null>> = {}): Snapshot {
  const ids = [...new Set(Object.values(lines).flatMap(([from, to]) => [from, to]))]
  const architecture: Architecture = {
    duration: 300,
    regions: seoulOnly(),
    elements: ids.map((id, index) => createElement('eks', { id, name: id, x: index * 200, y: 0 })),
    connections: Object.entries(lines).map(([id, [from, to]]) => createConnection(id, from, to)),
  }
  return {
    architecture,
    amounts: new Map(Object.entries(lines).map(([id, [, , amount]]) => [id, amount])),
    usages: new Map(Object.entries(usages)),
  }
}

const oneRoad = (amount: number) => snapshot({ c1: ['a', 'b', amount] })

describe('SPEC-015 바꾼 흔적 — 견주기', () => {
  it('달라진 연결에는 전의 굵기와 "초당 500 → 150"이 남는다', () => {
    expect(traceBetween(oneRoad(500), oneRoad(150)).roads).toEqual(new Map([['c1', { width: 8.7, label: { before: '초당 500', after: '→ 150' } }]]))
  })

  it.each([
    [500, 450, true], // 꼭 10%
    [500, 451, false],
    [500, 550, true],
    [5, 6, true], // 꼭 초당 1
    [5, 5.9, false],
    [0, 0.9, false],
    [0, 1, true],
  ])('초당 %d 이 %d 로: 전의 10%% 이상이고 초당 1 이상 달라져야 흔적이다', (before, after, traced) => {
    expect(traceBetween(oneRoad(before), oneRoad(after)).roads.has('c1')).toBe(traced)
  })

  it('흐르지 않던 길이 흐르면 전의 굵기는 가는 선(null)이다', () => {
    expect(traceBetween(oneRoad(0), oneRoad(500)).roads.get('c1')).toEqual({ width: null, label: { before: '초당 0', after: '→ 500' } })
  })

  it('AC-26 이름표는 가장 크게 달라진 셋까지만 붙고, 나머지는 굵기만 남는다', () => {
    const roads = (changes: readonly number[]): Lines => Object.fromEntries(changes.map((amount, index) => [`c${index}`, ['a', `to${index}`, amount] as const]))
    const { roads: traced } = traceBetween(snapshot(roads([1000, 1000, 1000, 1000, 1000])), snapshot(roads([800, 400, 1700, 850, 200])))

    expect([...traced.keys()]).toEqual(['c0', 'c1', 'c2', 'c3', 'c4'])
    expect([...traced].filter(([, { label }]) => label).map(([id]) => id)).toEqual(['c1', 'c2', 'c4'])
  })

  it('AC-20 없어진 연결은 전의 두 끝과 전의 굵기만 남는다. 새로 생긴 연결에는 흔적이 없다', () => {
    const before = snapshot({ c1: ['a', 'b', 500], c2: ['b', 'c', 500] })
    const { roads, gone } = traceBetween(before, snapshot({ c1: ['a', 'b', 500], c3: ['a', 'c', 500] }))

    expect(gone).toEqual([{ id: 'c2', width: 8.7, from: before.architecture.elements[1], to: before.architecture.elements[2] }])
    expect(roads.size).toBe(0)
  })

  it('AC-19 끼워 넣으면 있던 연결은 없어진 것이 아니라 새 두 길의 전의 것이다', () => {
    const { roads, gone } = traceBetween(snapshot({ c1: ['a', 'b', 500] }), snapshot({ c2: ['a', 'x', 500], c3: ['x', 'b', 150] }))

    expect(gone).toEqual([])
    expect(roads).toEqual(new Map([['c3', { width: 8.7, label: { before: '초당 500', after: '→ 150' } }]]))
  })

  it('AC-23 끼워 넣기를 되돌리면 되살아난 연결의 전의 것은 뒤 블록으로 들어가던 길이다', () => {
    const { roads, gone } = traceBetween(snapshot({ c2: ['a', 'x', 500], c3: ['x', 'b', 150] }), snapshot({ c1: ['a', 'b', 500] }))

    expect(gone).toEqual([])
    expect(roads).toEqual(new Map([['c1', { width: 5.7, label: { before: '초당 150', after: '→ 500' } }]]))
  })

  it('AC-21 막대는 10%p 이상 달라진 블록에만 전의 자리가 남는다. 한도가 없는 것과 없던 블록은 견주지 않는다', () => {
    const lines: Lines = { c1: ['a', 'b', 1] }
    const { usages } = traceBetween(
      snapshot(lines, { ten: 0.5, nine: 0.5, over: 1.25, none: null, was: 0.4 }),
      snapshot(lines, { ten: 0.6, nine: 0.59, over: 0.3, none: 0.9, fresh: 0.9 }),
    )
    expect(usages).toEqual(new Map([['ten', 0.5], ['over', 1.25]]))
  })
})

describe('SPEC-015 바꾼 흔적 — 남기는 것', () => {
  const user = createElement('user', { id: 'u', name: '사용자', x: 0, y: 0 })
  const base: Architecture = { ...snapshot({ c1: ['a', 'b', 1] }).architecture, elements: [user, ...snapshot({ c1: ['a', 'b', 1] }).architecture.elements] }
  const changedFirst = (change: Partial<{ x: number; name: string }>): Architecture => ({ ...base, elements: [{ ...base.elements[0], ...change }, ...base.elements.slice(1)] })

  it('AC-24 옮기기 · 이름 바꾸기 · 트래픽의 양과 모양 · 시험 길이는 흔적의 거리가 아니다', () => {
    if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
    const louder: Architecture = { ...base, elements: [{ ...user, settings: { requestsPerSecond: 9, shape: 'spike', location: 'korea' } }, ...base.elements.slice(1)] }
    for (const next of [changedFirst({ x: 20 }), changedFirst({ name: '손님' }), louder, { ...base, duration: 600 }]) expect(isTraced(base, next)).toBe(false)
  })

  it('SPEC-018 사용자의 위치를 바꾸면 흔적의 거리다: 양이 다른 리전으로 가거나 지연으로 실패한다', () => {
    if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
    const moved: Architecture = { ...base, elements: [{ ...user, settings: { ...user.settings, location: 'usEast' } }, ...base.elements.slice(1)] }
    expect(isTraced(base, moved)).toBe(true)
  })

  it('요소 · 연결 · 클러스터가 달라지면 흔적의 거리다', () => {
    for (const next of [{ ...base, elements: base.elements.slice(1) }, { ...base, connections: [] }, withNodes(base, { max: nodesOf(base).max + 1 })]) expect(isTraced(base, next)).toBe(true)
  })
})

describe('SPEC-020 리전 장애 — 바꾼 흔적', () => {
  it('장애의 값과 상태 확인의 값은 흔적을 남기지 않는다: 바꾸면 처음부터 다시 세어 견줄 앞의 것이 없다', () => {
    const base: Architecture = { duration: 300, regions: seoulOnly(), elements: [dns('dns')], connections: [] }
    const struck = { ...base, regions: base.regions.map((region) => ({ ...region, outage: DEFAULT_OUTAGE })) }
    expect(isTraced(base, struck)).toBe(false)
    expect(isTraced(struck, base)).toBe(false)
    expect(isTraced(base, { ...base, elements: [dns('dns', { healthCheck: { ...DEFAULT_HEALTH_CHECK, interval: 10 } })] })).toBe(false)
    expect(isTraced(base, { ...base, elements: [dns('dns', { policy: 'failover' })] })).toBe(true)
  })
})
