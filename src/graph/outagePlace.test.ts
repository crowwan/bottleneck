// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { GraphAxis, GraphPoint } from './graphData'
import { outageBands, outageMarkGroups, outageWordRow } from './outagePlace'

const AXIS: GraphAxis = { start: 0, end: 300, ticks: [] }

describe('SPEC-020 장애의 구간이 놓이는 곳', () => {
  it('AC-14 축에 드는 데까지만 남기고, 축 밖의 구간은 없다', () => {
    const shifted = { ...AXIS, start: 100, end: 400 }
    expect(outageBands([{ from: 60, to: 180 }, { from: 390, to: 500 }], shifted)).toEqual([{ from: 100, to: 180 }, { from: 390, to: 400 }])
    expect(outageBands([{ from: 0, to: 100 }, { from: 400, to: 500 }], shifted)).toEqual([])
  })

  it('AC-14 두 리전의 장애가 겹치거나 이어지면 구간 하나다', () => {
    expect(outageBands([{ from: 120, to: 240 }, { from: 60, to: 180 }], AXIS)).toEqual([{ from: 60, to: 240 }])
    expect(outageBands([{ from: 60, to: 240 }, { from: 90, to: 120 }], AXIS)).toEqual([{ from: 60, to: 240 }])
    expect(outageBands([{ from: 60, to: 90 }, { from: 90, to: 120 }], AXIS)).toEqual([{ from: 60, to: 120 }])
    expect(outageBands([{ from: 60, to: 90 }, { from: 120, to: 180 }], AXIS)).toHaveLength(2)
  })
})

describe('SPEC-020 장애의 글자가 놓이는 줄', () => {
  const row = (points: readonly GraphPoint[], from = 60, max = 1500) => outageWordRow([points], from, AXIS, max)

  it('트래픽의 선이 높으면 칸의 아래, 바닥 가까이면 위에 놓아 선과 겹치지 않는다', () => {
    expect(row([[0, 1200], [300, 1200]])).toBe('bottom')
    expect(row([[0, 200], [300, 200]])).toBe('top')
  })

  it('글자가 걸치는 데만 본다: 앞에서 낮다가 장애와 함께 뛰면 아래다', () => {
    expect(row([[0, 200], [59, 200], [60, 1200], [300, 1200]])).toBe('bottom')
    expect(row([[0, 1200], [70, 1200], [75, 100], [300, 100]])).toBe('top')
  })

  it('지난 선과 올 모양이 나뉜 자리도 함께 보고, 양 끝과 빈 값에서 깨지지 않는다', () => {
    expect(outageWordRow([[[0, 1200], [70, 1200]], [[70, 100], [300, 100]]], 60, AXIS, 1500)).toBe('top')
    expect(row([[0, 1200], [280, 1200], [285, 100], [300, 100]], 298)).toBe('top')
    expect(row([], 60)).toBe('bottom')
    expect(row([[0, 0], [300, 0]], 60, 0)).toBe('top')
  })
})

describe('SPEC-020 장애의 세로선의 자리', () => {
  it('AC-14 시각 순서로 놓고 같은 시각의 것은 선 하나로 모은다. 축 밖의 것은 없다', () => {
    const judged = { kind: 'judged', at: 150, checks: 3 } as const
    const moved = { kind: 'moved', at: 210 } as const
    const healthy = { kind: 'healthy', at: 210, checks: 3 } as const
    const returned = { kind: 'returned', at: 330 } as const
    expect(outageMarkGroups([moved, judged, healthy, returned], AXIS)).toEqual([{ at: 150, marks: [judged] }, { at: 210, marks: [moved, healthy] }])
    expect(outageMarkGroups([judged, moved], { ...AXIS, start: 180, end: 480 })).toEqual([{ at: 210, marks: [moved] }])
  })
})
