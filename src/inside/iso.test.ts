// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { facesOf, hatchOf, outlineOf, pathOf, pointsOf, project, type Box } from './iso'

const COS30 = Math.sqrt(3) / 2

describe('SPEC-017 AC-8 등각으로 옮기기', () => {
  it('바닥의 원점은 화면의 원점이다', () => {
    expect(project({ x: 0, y: 0, z: 0 })).toEqual({ x: 0, y: 0 })
  })

  it.each([
    ['x 는 오른쪽 아래로 30도', { x: 100, y: 0, z: 0 }, { x: 100 * COS30, y: 50 }],
    ['y 는 왼쪽 아래로 30도', { x: 0, y: 100, z: 0 }, { x: -100 * COS30, y: 50 }],
    ['높이는 곧바로 위로, 줄지 않는다', { x: 0, y: 0, z: 100 }, { x: 0, y: -100 }],
    ['셋을 더한 자리', { x: 60, y: 20, z: 10 }, { x: 40 * COS30, y: 30 }],
  ])('%s', (_, point, screen) => {
    const { x, y } = project(point)
    expect(x).toBeCloseTo(screen.x)
    expect(y).toBeCloseTo(screen.y)
  })

  const box: Box = { x: 10, y: 20, z: 5, w: 40, d: 30, h: 25 }

  it('상자의 면 셋은 윗면(높이 z + h), 왼쪽 옆면(앞 y), 오른쪽 옆면(앞 x)이다', () => {
    const { top, left, right } = facesOf(box)
    expect(top).toEqual([{ x: 10, y: 20, z: 30 }, { x: 50, y: 20, z: 30 }, { x: 50, y: 50, z: 30 }, { x: 10, y: 50, z: 30 }].map(project))
    expect(left).toEqual([{ x: 10, y: 50, z: 30 }, { x: 50, y: 50, z: 30 }, { x: 50, y: 50, z: 5 }, { x: 10, y: 50, z: 5 }].map(project))
    expect(right).toEqual([{ x: 50, y: 50, z: 30 }, { x: 50, y: 20, z: 30 }, { x: 50, y: 20, z: 5 }, { x: 50, y: 50, z: 5 }].map(project))
  })

  it('세 면은 앞 모서리에서 어긋나지 않고 만난다', () => {
    const { top, left, right } = facesOf(box)
    const corner = project({ x: 50, y: 50, z: 30 })
    for (const face of [top, left, right]) expect(face).toContainEqual(corner)
  })

  it('윤곽은 보이는 모서리 아홉을 한 번씩만 지난다: 둘레 여섯과 앞 모서리에서 만나는 셋', () => {
    const [outer, ...inner] = outlineOf(box)
    expect(outer).toHaveLength(7)
    expect(outer[0]).toEqual(outer[6])
    const corner = project({ x: 50, y: 50, z: 30 })
    expect(inner.flat().filter(({ x, y }) => x === corner.x && y === corner.y)).toHaveLength(2)
    expect(inner.reduce((edges, line) => edges + line.length - 1, 0)).toBe(3)
  })

  it('AC-12 빗금은 옆면 둘의 안에만 있고, 두 옆면이 만나는 모서리에서 이어진다', () => {
    const { left, right } = facesOf(box)
    const lines = hatchOf(box, 9)
    const within = ({ x, y }: { x: number; y: number }, [topStart, topEnd, bottomEnd, bottomStart]: typeof left) => {
      const along = (x - topStart.x) / (topEnd.x - topStart.x)
      const at = (from: typeof topStart, to: typeof topStart) => from.y + along * (to.y - from.y)
      return along >= -1e-9 && along <= 1 + 1e-9 && y >= at(topStart, topEnd) - 1e-9 && y <= at(bottomStart, bottomEnd) + 1e-9
    }
    expect(lines.length).toBeGreaterThan(4)
    for (const [from, to] of lines) expect([left, right].some((face) => within(from, face) && within(to, face))).toBe(true)
    const corner = left[1].x
    const meeting = lines.flat().filter(({ x }) => Math.abs(x - corner) < 1e-9).map(({ y }) => y.toFixed(3))
    expect(meeting.length).toBeGreaterThan(0)
    expect(meeting.length).toBe(new Set(meeting).size * 2)
  })

  it('SVG 의 글자는 소수 둘째 자리까지다', () => {
    expect(pointsOf([{ x: 1.23456, y: -2 }, { x: 0, y: 7.005 }])).toBe('1.23,-2 0,7')
    expect(pathOf([[{ x: 0, y: 0 }, { x: 1.234, y: 2 }], [{ x: 3, y: 4 }, { x: 5, y: 6 }]])).toBe('M0 0L1.23 2M3 4L5 6')
  })
})
