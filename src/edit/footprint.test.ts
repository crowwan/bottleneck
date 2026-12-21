// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { overlaps } from './footprint'

const ORIGIN = { x: 0, y: 0 }

describe('SPEC-003 겹침 — 블록 상자와 아래 이름표 자리에 둘레 틈(20px)을 더한 것끼리 겹치는가', () => {
  it('x·y 가 같은 두 블록은 겹친다', () => {
    expect(overlaps(ORIGIN, ORIGIN)).toBe(true)
  })

  it('x·y 가 달라도 상자가 닿으면 겹친다(오른쪽으로 100px, 아래로 100px)', () => {
    expect(overlaps(ORIGIN, { x: 100, y: 0 })).toBe(true)
    expect(overlaps(ORIGIN, { x: 0, y: 100 })).toBe(true)
  })

  it('가로는 156px(블록 116 + 틈 20·20) 떨어지면 겹치지 않고, 그보다 가까우면 겹친다', () => {
    expect(overlaps(ORIGIN, { x: 156, y: 0 })).toBe(false)
    expect(overlaps(ORIGIN, { x: 140, y: 0 })).toBe(true)
    expect(overlaps(ORIGIN, { x: -156, y: 0 })).toBe(false)
  })

  it('세로는 160px(블록 96 + 이름표 24 + 틈 20·20) 떨어지면 겹치지 않고, 그보다 가까우면 겹친다(이름표 자리까지 본다)', () => {
    expect(overlaps(ORIGIN, { x: 0, y: 160 })).toBe(false)
    expect(overlaps(ORIGIN, { x: 0, y: 140 })).toBe(true)
    expect(overlaps(ORIGIN, { x: 0, y: -160 })).toBe(false)
  })

  it('기준 예시의 요소끼리는 서로 겹치지 않는다(가로 200·세로 180 간격)', () => {
    const elements = BASELINE_ARCHITECTURE.elements
    const overlapping = elements.flatMap((a, index) =>
      elements.slice(index + 1).filter((b) => overlaps(a, b)).map((b) => `${a.id}-${b.id}`),
    )
    expect(overlapping).toEqual([])
  })

  it('＋ 로 놓는 오른쪽 한 칸(200px)과 아래 한 줄(180px)은 앞 요소와 겹치지 않는다', () => {
    expect(overlaps(ORIGIN, { x: 200, y: 0 })).toBe(false)
    expect(overlaps(ORIGIN, { x: 200, y: 180 })).toBe(false)
  })
})
