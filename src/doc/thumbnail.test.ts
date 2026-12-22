// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, type Architecture, type SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER } from '../sim/products'
import { THUMB_VIEW, thumbnailOf, type Thumbnail } from './thumbnail'

function at(id: string, x: number, y: number): SimElement {
  return createElement('eks', { id, name: id, x, y })
}

function architectureOf(elements: readonly SimElement[]): Architecture {
  const connections = elements.slice(1).map((element, index) => createConnection(`c${index}`, elements[index].id, element.id))
  return { duration: 300, cluster: DEFAULT_CLUSTER, elements, connections }
}

// 그린 것이 모두 그림 칸 안에 있고 숫자가 유한한가(0 으로 나누면 Infinity·NaN 이 나온다)
function expectInsideView({ boxes, lines }: Thumbnail): void {
  const numbers = [...boxes.flatMap((box) => [box.x, box.y, box.width, box.height]), ...lines.flatMap((line) => [line.x1, line.y1, line.x2, line.y2])]
  for (const value of numbers) expect(Number.isFinite(value)).toBe(true)
  for (const box of boxes) {
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(THUMB_VIEW.width)
    expect(box.y + box.height).toBeLessThanOrEqual(THUMB_VIEW.height)
  }
}

function centerOf(boxes: Thumbnail['boxes']): { x: number; y: number } {
  const left = Math.min(...boxes.map((box) => box.x))
  const right = Math.max(...boxes.map((box) => box.x + box.width))
  const top = Math.min(...boxes.map((box) => box.y))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  return { x: (left + right) / 2, y: (top + bottom) / 2 }
}

describe('SPEC-004 예시 작은 그림', () => {
  it('요소가 없으면 아무것도 그리지 않는다(빈 칸)', () => {
    expect(thumbnailOf({ duration: 300, cluster: DEFAULT_CLUSTER, elements: [], connections: [] })).toEqual({ boxes: [], lines: [] })
  })

  it('요소 하나여도 0 으로 나누지 않고 그림 칸 가운데에 작게 그린다', () => {
    const thumbnail = thumbnailOf(architectureOf([at('a', 340, -120)]))

    expect(thumbnail.boxes).toHaveLength(1)
    expectInsideView(thumbnail)
    expect(centerOf(thumbnail.boxes)).toEqual({ x: THUMB_VIEW.width / 2, y: THUMB_VIEW.height / 2 })
    // 하나뿐이어도 칸을 꽉 채우지 않는다(예시의 블록과 비슷한 크기)
    expect(thumbnail.boxes[0].height).toBeLessThan(THUMB_VIEW.height / 2)
  })

  it('세로로만 놓인 것도 0 으로 나누지 않고 칸 안에 든다', () => {
    const thumbnail = thumbnailOf(architectureOf([at('a', 0, 0), at('b', 0, 180), at('c', 0, 360), at('d', 0, 540)]))

    expect(thumbnail.boxes).toHaveLength(4)
    expectInsideView(thumbnail)
    expect(new Set(thumbnail.boxes.map((box) => box.x)).size).toBe(1)
  })

  it('가로로만 놓인 것도 칸 안에 들고 왼쪽에서 오른쪽 차례가 그대로다', () => {
    const thumbnail = thumbnailOf(architectureOf([at('a', 0, 0), at('b', 200, 0), at('c', 400, 0)]))

    expectInsideView(thumbnail)
    const xs = thumbnail.boxes.map((box) => box.x)
    expect(xs).toEqual([...xs].sort((a, b) => a - b))
    expect(new Set(thumbnail.boxes.map((box) => box.y)).size).toBe(1)
  })

  it('기준 예시는 요소마다 네모, 연결마다 선을 그리고 모두 칸 안에 든다', () => {
    const thumbnail = thumbnailOf(BASELINE_ARCHITECTURE)

    expect(thumbnail.boxes.map((box) => box.id)).toEqual(BASELINE_ARCHITECTURE.elements.map((element) => element.id))
    expect(thumbnail.lines.map((line) => line.id)).toEqual(BASELINE_ARCHITECTURE.connections.map((connection) => connection.id))
    expectInsideView(thumbnail)
    expect(centerOf(thumbnail.boxes).x).toBeCloseTo(THUMB_VIEW.width / 2)
  })

  it('선은 두 요소 네모의 가운데를 잇는다', () => {
    const thumbnail = thumbnailOf(architectureOf([at('a', 0, 0), at('b', 200, 180)]))
    const [a, b] = thumbnail.boxes
    const [line] = thumbnail.lines

    expect(line).toEqual({ id: 'c0', x1: a.x + a.width / 2, y1: a.y + a.height / 2, x2: b.x + b.width / 2, y2: b.y + b.height / 2 })
  })

  it('요소 자리의 비율을 지킨다(가로·세로를 같은 배율로 줄인다)', () => {
    const thumbnail = thumbnailOf(architectureOf([at('a', 0, 0), at('b', 200, 180)]))
    const [a, b] = thumbnail.boxes

    expect((b.x - a.x) / (b.y - a.y)).toBeCloseTo(200 / 180)
    expect(a.width / a.height).toBeCloseTo(116 / 96)
  })
})
