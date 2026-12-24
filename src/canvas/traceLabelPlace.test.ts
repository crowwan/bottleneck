// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { applyCommand } from '../edit/commands'
import { BLOCK_SIZE } from '../edit/footprint'
import type { Architecture } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { roadLabelAt } from './overflowPlace'
import { serviceBoxOf } from './servicePlace'
import { connectionLineOf, servicePlacesOf } from './toFlow'
import { TRACE_LABEL_SIZE, traceLabelPlaces } from './traceLabelPlace'

type Box = { x: number; y: number; width: number; height: number }

const boxAt = (center: { x: number; y: number }, { width, height } = TRACE_LABEL_SIZE): Box => ({ x: center.x - width / 2, y: center.y - height / 2, width, height })
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

function placed({ architecture, labelled, overflowing = [] }: { architecture: Architecture; labelled: string[]; overflowing?: string[] }): Box[] {
  return [...traceLabelPlaces(architecture, labelled, new Set(overflowing)).values()].map((at) => boxAt(at))
}

function expectClear(boxes: Box[], architecture: Architecture): void {
  for (const box of boxes) {
    for (const { x, y, name } of architecture.elements) expect(overlaps(box, { x, y, ...BLOCK_SIZE }), name).toBe(false)
  }
  boxes.forEach((box, index) => boxes.slice(index + 1).forEach((other) => expect(overlaps(box, other)).toBe(false)))
}

describe('SPEC-015 바꾼 흔적 — 이름표의 자리', () => {
  const { architecture } = exampleById('apiDb')

  it('나란한 두 블록 사이에서는 길의 가운데 아래에 있다', () => {
    const [from, to] = architecture.elements.slice(2)
    const line = connectionLineOf(from, to)
    const at = traceLabelPlaces(architecture, ['c3'], new Set()).get('c3')
    expect(at?.x).toBeCloseTo((line.x1 + line.x2) / 2)
    expect(at?.y).toBeGreaterThan(line.y1)
  })

  it('AC-19 끼운 요소가 아래로 비켜 비스듬해진 길에서도 블록에 가리지 않는다', () => {
    const inserted = applyCommand(architecture, { type: 'insertElement', connection: 'c3', element: { kind: 'cache' } }, 50)
    if (!inserted.ok) throw new Error(inserted.reason)
    const roads = inserted.architecture.connections.slice(-2).map(({ id }) => id)

    expectClear(placed({ architecture: inserted.architecture, labelled: roads }), inserted.architecture)
  })

  it('Service 이름표와 넘침의 이름표를 비킨다', () => {
    const [service] = [...servicePlacesOf(architecture)]
    const api = architecture.elements[2]
    const boxes = placed({ architecture, labelled: ['c2', 'c3'], overflowing: ['c3'] })

    expectClear(boxes, architecture)
    for (const box of boxes) expect(overlaps(box, serviceBoxOf(api, service[1]))).toBe(false)
    const line = connectionLineOf(api, architecture.elements[3])
    const overflow = boxAt(roadLabelAt(line, { x: 0, y: 1 }), { width: 60, height: 27 })
    expect(overlaps(boxes[1], overflow)).toBe(false)
  })
})
