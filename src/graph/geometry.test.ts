// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { axisRatio, behindPath, LANE_VIEW, linePath, markerSide, nodeUpPlace, sectionOf, stepPath, tickAlign } from './geometry'
import type { GraphPoint } from './graphData'

const AXIS = { start: 0, end: 300, ticks: [] }

// 경로 글자 → 꼭짓점들. H·V 도 앞 점에서 이어 푼다
function cornersOf(path: string): Array<[number, number]> {
  const corners: Array<[number, number]> = []
  let x = 0
  let y = 0
  for (const [, command, numbers] of path.matchAll(/([MLHV])([^MLHVZ]*)/g)) {
    const values = numbers.trim().split(' ').map(Number)
    if (command === 'H') x = values[0]
    else if (command === 'V') y = values[0]
    else [x, y] = values
    corners.push([x, y])
  }
  return corners
}

// 좌표를 다시 (시각, 값)으로: 값 0 과 max 가 놓이는 높이를 경로에서 구해 되돌린다
function valuesOf(path: string, max: number): Array<[number, number]> {
  const [[, bottom], [, top]] = cornersOf(linePath([[0, 0], [1, max]], AXIS, max))
  return cornersOf(path).map(([x, y]) => [Math.round((x / LANE_VIEW.width) * 300), Math.round(((bottom - y) / (bottom - top)) * max)])
}

describe('SPEC-005 그래프의 시간 축', () => {
  it('AC-17 시각의 자리는 (시각 − 왼쪽 끝) ÷ 축의 길이다', () => {
    expect(axisRatio(AXIS, 0)).toBe(0)
    expect(axisRatio(AXIS, 150)).toBe(0.5)
    expect(axisRatio(AXIS, 300)).toBe(1)
  })

  it('AC-28 축이 밀려 있어도 왼쪽 끝부터 잰다', () => {
    expect(axisRatio({ start: 100, end: 400, ticks: [] }, 400)).toBe(1)
    expect(axisRatio({ start: 100, end: 400, ticks: [] }, 175)).toBe(0.25)
  })

  it('길이가 0 인 축에서도 유한한 수다', () => {
    expect(axisRatio({ start: 0, end: 0, ticks: [] }, 0)).toBe(0)
  })
})

describe('SPEC-005 눈금 글자', () => {
  it('양 끝의 눈금은 글자가 안쪽으로, 나머지는 가운데에 놓인다', () => {
    expect([0, 0.2, 0.8, 1].map(tickAlign)).toEqual(['start', 'center', 'center', 'end'])
  })
})

describe('SPEC-005 그래프의 선', () => {
  it('값이 클수록 위에 있고, 0 과 최댓값의 선이 칸 안에 온전히 든다', () => {
    const [[, low], [, high]] = cornersOf(linePath([[0, 0], [300, 1000]], AXIS, 1000))

    expect(high).toBeLessThan(low)
    expect(high).toBeGreaterThan(0)
    expect(low).toBeLessThan(LANE_VIEW.height)
  })

  it('최댓값이 0 이면 선이 바닥에 붙고 좌표가 깨지지 않는다', () => {
    const flat = cornersOf(linePath([[0, 0], [300, 0]], AXIS, 0))

    expect(flat).toEqual(cornersOf(linePath([[0, 0], [300, 0]], AXIS, 1000)))
  })

  it('점이 없으면 빈 경로다', () => {
    expect(linePath([], AXIS, 1000)).toBe('')
    expect(stepPath([], AXIS, 1000)).toBe('')
  })

  it('처리 한도는 다음 점까지 그 값으로 가다가 그 시각에 바로 바뀐다', () => {
    expect(valuesOf(stepPath([[0, 600], [60, 800], [120, 800]], AXIS, 1000), 1000)).toEqual([
      [0, 600],
      [60, 600],
      [60, 800],
      [120, 800],
      [120, 800],
    ])
  })
})

describe('SPEC-005 구간의 선', () => {
  const line: readonly GraphPoint[] = [[0, 0], [100, 100], [200, 100]]

  it('구간의 두 끝은 이웃한 점 사이를 이어 구한다', () => {
    expect(sectionOf(line, { from: 50, to: 150 })).toEqual([[50, 50], [100, 100], [150, 100]])
  })

  it('점이 있는 시각 밖으로 넘치는 구간은 점이 있는 데까지만이다', () => {
    expect(sectionOf(line, { from: 150, to: 999 })).toEqual([[150, 100], [200, 100]])
  })

  it('점이 없거나 구간이 점과 겹치지 않으면 비어 있다', () => {
    expect(sectionOf([], { from: 0, to: 10 })).toEqual([])
    expect(sectionOf(line, { from: 300, to: 400 })).toEqual([])
  })
})

describe('SPEC-005 못 따라간 동안의 면', () => {
  it('들어오는 양의 선과 처리 한도의 계단 사이를 채운다', () => {
    const path = behindPath([[0, 900], [120, 900]], [[0, 500], [60, 700]], { from: 0, to: 120 }, AXIS, 1000)

    expect(path.endsWith('Z')).toBe(true)
    // 위로 갔다가(들어오는 양) 아래로 돌아온다(한도의 계단)
    expect(valuesOf(path, 1000)).toEqual([[0, 900], [60, 900], [60, 900], [120, 900], [120, 700], [60, 700], [60, 500], [0, 500]])
  })

  it('들어오는 양이 한도 아래로 내려가는 곳에서는 만나는 시각까지만 채운다', () => {
    // 100→200 에서 900 이 100 으로 내린다. 한도 500 과는 150 에서 만난다
    const path = behindPath([[0, 900], [100, 900], [200, 100]], [[0, 500]], { from: 0, to: 200 }, AXIS, 1000)
    const corners = valuesOf(path, 1000)

    expect(Math.max(...corners.map(([at]) => at))).toBe(150)
    expect(Math.min(...corners.map(([, value]) => value))).toBe(500)
  })

  it('구간 안에서 한도를 넘지 않으면 면이 없다', () => {
    expect(behindPath([[0, 300], [100, 300]], [[0, 500]], { from: 0, to: 100 }, AXIS, 1000)).toBe('')
  })
})

describe('SPEC-005 이름표가 놓이는 쪽', () => {
  it('선의 오른쪽에 두다가 반을 넘으면 왼쪽으로 간다', () => {
    expect(markerSide(0, false)).toBe('right')
    expect(markerSide(0.4, false)).toBe('right')
    expect(markerSide(0.6, false)).toBe('left')
    expect(markerSide(1, false)).toBe('left')
  })

  it('시각뿐이면 짧아서 오른쪽 끝에 가까울 때만 왼쪽으로 간다', () => {
    expect(markerSide(0.8, true)).toBe('right')
    expect(markerSide(0.9, true)).toBe('left')
  })
})

describe('SPEC-006 노드가 뜬 시각의 글자', () => {
  it('AC-29 선의 왼쪽에 놓이고, 축의 왼쪽 끝이라 글자가 들지 않으면 오른쪽으로 간다. 번호가 길면 더 넓게 본다', () => {
    expect(nodeUpPlace(0, 2)).toMatchObject({ side: 'right', from: 0 })
    expect(nodeUpPlace(0.16, 2)).toMatchObject({ side: 'right', from: 0.16 })
    expect(nodeUpPlace(0.18, 2)).toMatchObject({ side: 'left', to: 0.18 })
    expect(nodeUpPlace(0.18, 10)).toMatchObject({ side: 'right' })
    expect(nodeUpPlace(1, 2)).toMatchObject({ side: 'left', to: 1 })
  })
})
