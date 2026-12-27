// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Line } from '../frames/connectionLine'
import { ROAD_LABEL_SIZE, roadLabelAt, overflowSide } from './overflowPlace'
import type { ServicePlace } from '../frames/servicePlace'

const RIGHTWARD: Line = { x1: 0, y1: 0, x2: 72, y2: 0 }
const DOWNWARD: Line = { x1: 0, y1: 0, x2: 0, y2: 100 }
const place = (part: Partial<ServicePlace>): ServicePlace => ({ side: 'left', x: 'before', y: 'above', row: 0, crowded: false, ...part })

describe('SPEC-015 넘침 — 빨간 줄과 이름표의 자리', () => {
  it('빨간 줄은 흐르는 쪽을 보고 오른쪽 가장자리다', () => {
    expect(overflowSide(RIGHTWARD, undefined)).toEqual({ x: 0, y: 1 })
    expect(overflowSide(DOWNWARD, undefined)).toEqual({ x: -1, y: 0 })
  })

  it('그쪽에 Service 이름표가 있으면 반대쪽이다', () => {
    expect(overflowSide(RIGHTWARD, place({ y: 'above' }))).toEqual({ x: 0, y: 1 })
    expect(overflowSide(RIGHTWARD, place({ y: 'below' })).y).toBe(-1)
    expect(overflowSide(DOWNWARD, place({ side: 'top', x: 'before' })).x).toBe(1)
    expect(overflowSide(DOWNWARD, place({ side: 'top', x: 'after' })).x).toBe(-1)
  })

  it('길이가 없는 선에서도 값이 선다', () => {
    expect(overflowSide({ x1: 5, y1: 5, x2: 5, y2: 5 }, undefined)).toEqual({ x: 0, y: 1 })
  })

  it('어느 쪽으로 난 길이든 이름표의 상자는 길의 가운데 선에서 10px 이상 떨어진다', () => {
    const { width, height } = ROAD_LABEL_SIZE
    for (let degree = 0; degree < 360; degree += 15) {
      const angle = (degree * Math.PI) / 180
      const line: Line = { x1: 0, y1: 0, x2: 200 * Math.cos(angle), y2: 200 * Math.sin(angle) }
      const side = overflowSide(line, undefined)
      const center = roadLabelAt(line, side)
      const corners = [-1, 1].flatMap((h) => [-1, 1].map((v) => ({ x: center.x + (h * width) / 2, y: center.y + (v * height) / 2 })))
      const distances = corners.map(({ x, y }) => (x - line.x2 / 2) * side.x + (y - line.y2 / 2) * side.y)
      expect(Math.min(...distances), `${degree}도`).toBeGreaterThanOrEqual(10 - 1e-9)
    }
  })
})
