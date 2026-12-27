// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { connectionLineOf } from '../frames/connectionLine'
import { diagramFramesOf } from '../frames/diagramRects'
import { blockBoxOf, clusterFrameOf } from '../frames/frameRect'
import type { Architecture } from '../sim/architecture'
import { EXAMPLES } from '../sim/examples'
import { createElement } from '../sim/products'
import { thirtyElements } from '../test/architectures'
import { exampleBeforeFrames } from '../test/examplesBeforeFrames'
import { recordRun } from '../test/recordRun'
import { createEditor, edit, undo, type Editor } from './editor'
import { misfitsOf } from './fit'
import { BLOCK_SIZE, overlaps } from './footprint'
import { COLUMNS, tidied, zoneOf } from './tidy'

const OLD_EXAMPLES = EXAMPLES.map(({ id }) => exampleBeforeFrames(id))
const SAMPLES = [...OLD_EXAMPLES.map(({ name, architecture }) => ({ name, architecture })), { name: '요소 30개', architecture: thirtyElements() }]

function expectNoOverlap({ elements }: Architecture): void {
  elements.forEach((element, index) => {
    for (const other of elements.slice(index + 1)) expect(overlaps(element, other), `${element.name} · ${other.name}`).toBe(false)
  })
}

function tidy(editor: Editor): Editor {
  const result = edit(editor, { type: 'tidy' })
  if (!result.ok) throw new Error('정리는 늘 받는다')
  return result.editor
}

const placesOf = ({ elements }: Architecture) => Object.fromEntries(elements.map(({ id, x, y }) => [id, [x, y]]))

describe('SPEC-016 정리', () => {
  it.each(SAMPLES)('AC-16 · AC-21 $name: 열의 차례가 사용자 | Route 53 | 퍼블릭 | 프라이빗 | 데이터 | 외부 API 이고 SQS 는 VPC 아래다. 틀이 어긋나지 않고 블록이 겹치지 않는다', ({ architecture }) => {
    const tidy = tidied(architecture)
    expect([...misfitsOf(tidy)]).toEqual([])
    expectNoOverlap(tidy)

    const ends = COLUMNS.map((zone) => tidy.elements.filter((element) => zoneOf(element) === zone).map(({ x }) => x)).filter((xs) => xs.length > 0)
    ends.slice(1).forEach((xs, index) => expect(Math.min(...xs)).toBeGreaterThan(Math.max(...ends[index])))
    const vpc = diagramFramesOf(tidy.elements, clusterFrameOf(tidy)).find(({ kind }) => kind === 'vpc')?.rect
    if (vpc === undefined) throw new Error('VPC 가 없다')
    for (const queue of tidy.elements.filter(({ kind }) => kind === 'queue')) expect(blockBoxOf(queue).y).toBeGreaterThan(vpc.y + vpc.height)
  })

  it.each(SAMPLES)('AC-17 · AC-18 $name: 두 번째 정리는 아무것도 바꾸지 않고 기록에도 쌓이지 않으며, 되돌리기 한 번에 전의 자리로 간다', ({ architecture }) => {
    const once = tidy(createEditor(architecture))
    expect(once.past).toHaveLength(1)
    expect(tidy(once)).toBe(once)
    expect(undo(once).present).toBe(architecture)
  })

  it('자리만 바뀌고 값과 연결은 그대로다. 왼쪽 위 끝은 있던 곳(격자)이고, 어디에 있었든 모양은 같다', () => {
    const { architecture } = exampleBeforeFrames('asyncQueue')
    const far = { ...architecture, elements: architecture.elements.map((element) => ({ ...element, x: element.x + 1003, y: element.y - 507 })) }
    const near = tidied(architecture)
    expect(tidied(far).elements).toEqual(near.elements.map((element) => ({ ...element, x: element.x + 1000, y: element.y - 500 })))
    expect(tidied(far).connections).toBe(far.connections)
  })

  it('열 안의 차례: 발생원에서 가까운 것 먼저, 같으면 지금 위에 있는 것 먼저. 이어지지 않은 것은 맨 아래', () => {
    const base = exampleBeforeFrames('apiDb').architecture
    const extra = [
      createElement('eks', { id: 'alone', name: '혼자', x: 0, y: -900 }),
      createElement('eks', { id: 'upper', name: '위', x: 0, y: -500 }),
    ]
    const elements = [...base.elements, ...extra]
    const connections = [...base.connections, { ...base.connections[1], id: 'c9', to: 'upper' }]
    const places = placesOf(tidied({ ...base, elements, connections }))
    const rows = ['upper', 'api', 'alone'].map((id) => places[id][1])
    expect(rows).toEqual([rows[0], rows[0] + 180, rows[0] + 360])
  })

  // 예시마다 사용자와 첫 요소 사이에 Route 53 을 끼운 것
  const SPLIT_SAMPLES = SAMPLES.map(({ name, architecture }) => {
    const first = architecture.connections.find(({ from }) => from === 'user')
    const inserted = edit(createEditor(architecture), { type: 'insertElement', connection: first?.id ?? '', element: { kind: 'dns' } })
    if (!inserted.ok) throw new Error('끼워지지 않음')
    return { name, architecture: inserted.editor.present }
  })

  it.each(SPLIT_SAMPLES)('SPEC-019 AC-1 $name: Route 53 은 사용자와 리전 틀 사이의 열에 놓이고, 두 번째 정리는 아무것도 바꾸지 않는다', ({ architecture }) => {
    const tidy = tidied(architecture)
    expect([...misfitsOf(tidy)]).toEqual([])
    expectNoOverlap(tidy)
    const boxOf = (kind: string) => {
      const element = tidy.elements.find((each) => each.kind === kind)
      if (element === undefined) throw new Error(`${kind} 가 없다`)
      return blockBoxOf(element)
    }
    const [user, dns] = [boxOf('source'), boxOf('dns')]
    const region = diagramFramesOf(tidy.elements, clusterFrameOf(tidy)).find(({ kind }) => kind === 'region')?.rect
    expect(dns.x).toBeGreaterThan(user.x + user.width)
    expect(region?.x).toBeGreaterThan(dns.x + dns.width)
    expect(dns.y).toBe(user.y)
    expect(tidied(tidy)).toBe(tidy)
  })

  it('SPEC-019 틀이 없으면 사용자 · Route 53 · 외부 API 가 차례로 선다', () => {
    const place = (id: string) => ({ id, name: id, x: 0, y: 0 })
    const elements = [createElement('externalAi', place('ai')), createElement('route53', place('dns')), createElement('user', place('user'))]
    const places = placesOf(tidied({ ...exampleBeforeFrames('apiDb').architecture, elements, connections: [] }))
    expect(places.user[0]).toBeLessThan(places.dns[0] - BLOCK_SIZE.width)
    expect(places.dns[0]).toBeLessThan(places.ai[0] - BLOCK_SIZE.width)
  })

  it('요소가 없으면 그대로다', () => {
    const blank = { ...exampleBeforeFrames('apiDb').architecture, elements: [], connections: [] }
    expect(tidied(blank)).toBe(blank)
  })
})

describe('SPEC-016 예시 일곱의 자리', () => {
  it.each(EXAMPLES)('AC-20 $name: 정리한 자리 그대로라 틀이 어긋나지 않는다', ({ architecture }) => {
    expect([...misfitsOf(architecture)]).toEqual([])
    expect(placesOf(tidied(architecture))).toEqual(placesOf(architecture))
  })

  it.each(EXAMPLES)('AC-20 $name: 돌린 결과가 자리를 바꾸기 전과 같다', ({ id, architecture }) => {
    const seconds = architecture.duration
    expect(recordRun(architecture, seconds)).toEqual(recordRun(exampleBeforeFrames(id).architecture, seconds))
  })

  it.each(EXAMPLES)('$name: 선이 이름표나 다른 블록, 클러스터 틀의 머리를 지나지 않는다', ({ architecture }) => {
    for (const { from: source, to: target } of architecture.connections) {
      const find = (id: string) => architecture.elements.find((element) => element.id === id)
      const [from, to] = [find(source), find(target)]
      if (!from || !to) throw new Error('끝이 없는 연결')
      const frame = clusterFrameOf(architecture)
      const head = frame && { x: frame.x, y: frame.y, width: 130, height: 28 } // "EKS 클러스터 노드 4"와 들어가기 단추
      const { x1, y1, x2, y2 } = connectionLineOf(from, to)
      const [start, end] = [{ x: x1, y: y1 }, { x: x2, y: y2 }]
      if (head) expect(crosses(start, end, head), `${source} → ${target} 이 클러스터의 머리를`).toBe(false)
      for (const element of architecture.elements) {
        // 이름표: 블록 아래 가운데, 글자 폭만큼. 여기의 이름은 모두 40px 안팎이다
        const label = { x: element.x + BLOCK_SIZE.width / 2 - 26, y: element.y + BLOCK_SIZE.height + 4, width: 52, height: 20 }
        const block = { x: element.x, y: element.y, ...BLOCK_SIZE }
        expect(crosses(start, end, label), `${source} → ${target} 이 ${element.name} 의 이름표를`).toBe(false)
        if (element !== from && element !== to) expect(crosses(start, end, block), `${source} → ${target} 이 ${element.name} 을`).toBe(false)
      }
    }
  })
})

type Point = { readonly x: number; readonly y: number }

function crosses(start: Point, end: Point, box: { x: number; y: number; width: number; height: number }): boolean {
  return Array.from({ length: 401 }, (_, index) => index / 400).some((at) => {
    const [x, y] = [start.x + (end.x - start.x) * at, start.y + (end.y - start.y) * at]
    return x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height
  })
}
