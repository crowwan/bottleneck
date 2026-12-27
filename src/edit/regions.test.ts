// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { regionFramesOf } from '../frames/diagramRects'
import { createConnection, FIRST_REGION_ID, KINDS, regionIdOf, type Architecture } from '../sim/architecture'
import { createElement } from '../sim/products'
import { readResult, type SimState } from '../sim/step'
import { ONE_SECOND, run } from '../sim/testing'
import { validateArchitecture } from '../sim/validate'
import { SECOND_REGION_ID, routedRegions, twentyInTwoRegions, twoRegions } from '../test/architectures'
import { applyCommand, type EditCommand } from './commands'
import { createEditor, edit, endBatch, redo, undo, type Editor } from './editor'
import { misfitsOf } from './fit'
import { overlaps } from './footprint'
import { insertMoved, land, moveTo, nudge } from './moves'
import { tidied } from './tidy'

const [SEOUL, VIRGINIA] = [FIRST_REGION_ID, SECOND_REGION_ID]
const TWO = twoRegions()

function find({ elements }: Architecture, id: string | null) {
  const found = elements.find((element) => element.id === id)
  if (!found) throw new Error(`${String(id)} 가 없다`)
  return found
}
const regionIn = (architecture: Architecture, id: string | null) => regionIdOf(find(architecture, id))

function apply(command: EditCommand, architecture = TWO) {
  const result = applyCommand(architecture, command, 100)
  if (!result.ok) throw new Error(result.reason)
  return { architecture: result.architecture, region: result.created.elementId === null ? null : regionIn(result.architecture, result.created.elementId), id: result.created.elementId }
}

// 끌어 놓기 한 번
function drag(architecture: Architecture, ids: readonly string[], x: number, y: number): { editor: Editor; landing: string } {
  const { editor, landing } = land(moveTo(createEditor(architecture), ids, x, y), ids)
  return { editor: endBatch(editor), landing }
}

describe('SPEC-018 놓기와 옮기기 — 새 요소의 리전', () => {
  it('AC-12 끌어 놓으면 놓은 곳을 품은 리전이고, 어느 틀에도 들지 않으면 가장 가까운 리전이다. 틀 밖의 종류는 리전이 없다', () => {
    const at = (x: number, y: number, kind: 'db' | 'source' = 'db') => apply({ type: 'addElement', kind, x, y }).region
    const [seoul, virginia] = regionFramesOf(TWO).map(({ frames }) => frames[0].rect)
    expect(at(740, 20)).toBe(SEOUL)
    expect(at(740, 400)).toBe(VIRGINIA)
    expect(at(740, seoul.y - 300)).toBe(SEOUL)
    expect(at(740, virginia.y + virginia.height + 100)).toBe(VIRGINIA)
    expect(at(-200, 400, 'source')).toBeNull()
  })

  it('AC-12 눌러 놓으면 받은 리전의 제 틀에, 받지 않으면 첫 리전에 놓인다. 없는 리전이면 받지 않는다', () => {
    const home = (region?: string): EditCommand => ({ type: 'addAtHome', kind: 'cache', x: 0, y: 0, region })
    for (const [asked, region] of [[VIRGINIA, VIRGINIA], [undefined, SEOUL]] as const) {
      const placed = apply(home(asked))
      expect(placed.region).toBe(region)
      expect([...misfitsOf(placed.architecture)]).toEqual([])
    }
    expect(applyCommand(TWO, home('nope'), 100)).toMatchObject({ ok: false, reason: 'unknownRegion' })
  })

  it('AC-12 이어 놓기는 앞 요소의 리전이다. 앞이 틀 밖의 것이면 첫 리전이다', () => {
    expect(apply({ type: 'addConnected', from: 'virginia-api', kind: 'cache' }).region).toBe(VIRGINIA)
    expect(apply({ type: 'addConnected', from: 'seoul-api', kind: 'cache' }).region).toBe(SEOUL)
    expect(apply({ type: 'addConnected', from: 'us', kind: 'loadBalancer' }).region).toBe(SEOUL)
  })

  it('AC-12 끼워 넣기는 앞 요소의 리전, 앞이 틀 밖의 것이면 뒤 요소의 리전이다. 캔버스에 있던 블록을 끼워도 같다', () => {
    const into = (connection: string, kind: 'cache' | 'loadBalancer') => apply({ type: 'insertElement', connection, element: { kind } }).region
    expect(into('c-cross', 'cache')).toBe(VIRGINIA)
    expect(into('c-us', 'loadBalancer')).toBe(VIRGINIA)
    expect(into('c-korea', 'loadBalancer')).toBe(SEOUL)

    const loose = { ...TWO, elements: [...TWO.elements, createElement('elasticache', { id: 'loose', name: '캐시', x: 740, y: -180 }, SEOUL)] }
    const editor = insertMoved(createEditor(loose), 'loose', 'c-virginia-db')
    expect(regionIn(editor.present, 'loose')).toBe(VIRGINIA)
    expect(validateArchitecture(editor.present)).toEqual([])
  })

  it('AC-12 사용자와 외부 API 사이처럼 앞뒤가 모두 틀 밖이면 첫 리전이다', () => {
    const outside: Architecture = { ...TWO, connections: [...TWO.connections, createConnection('c-out', 'us', 'ai')], elements: [...TWO.elements, createElement('externalAi', { id: 'ai', name: 'AI', x: 1200, y: 360 })] }
    expect(apply({ type: 'insertElement', connection: 'c-out', element: { kind: 'compute' } }, outside).region).toBe(SEOUL)
  })

  it('AC-12 · AC-14 정리한 두 리전에 눌러 놓은 것은 어느 종류든 다른 블록에 겹치지 않고 제 리전에 있다', () => {
    const tidy = tidied(twentyInTwoRegions())
    for (const region of [SEOUL, VIRGINIA]) {
      for (const kind of KINDS) {
        const placed = apply({ type: 'addAtHome', kind, x: 0, y: 0, region }, tidy)
        expect([region, null]).toContain(placed.region)
        expect(tidy.elements.filter((element) => overlaps(element, find(placed.architecture, placed.id))).map(({ id }) => id), `${region} ${kind}`).toEqual([])
      }
    }
  })
})

describe('SPEC-018 놓기와 옮기기 — 다른 리전으로', () => {
  it('AC-13 다른 리전의 틀 안으로 끌어 놓으면 그 리전의 것이 되고 연결은 그대로다. 끄는 동안에는 바뀌지 않고, 되돌리기 한 번에 돌아온다', () => {
    const held = moveTo(createEditor(TWO), ['virginia-db'], 740, 100)
    expect(regionIn(held.present, 'virginia-db')).toBe(VIRGINIA)
    const { editor } = drag(TWO, ['virginia-db'], 740, 100)
    expect(regionIn(editor.present, 'virginia-db')).toBe(SEOUL)
    expect(editor.present.connections).toBe(TWO.connections)
    expect([...misfitsOf(editor.present)]).toEqual([])
    expect(validateArchitecture(editor.present)).toEqual([])
    expect(editor.past).toHaveLength(1)
    expect(undo(editor).present).toBe(TWO)
  })

  it('AC-13 제 리전의 틀 밖이라도 다른 리전의 틀 안이 아니면 제 리전의 것이다', () => {
    const { editor } = drag(TWO, ['virginia-db'], 740, 700)
    expect(regionIn(editor.present, 'virginia-db')).toBe(VIRGINIA)
  })

  it('AC-13 여럿을 같이 끌면 블록마다 놓인 곳의 리전을 따른다. 틀 밖의 것은 리전이 없다', () => {
    const { editor } = drag(TWO, ['virginia-api', 'virginia-db', 'us'], 480, 100)
    expect(['virginia-api', 'virginia-db', 'virginia-alb', 'us'].map((id) => regionIn(editor.present, id))).toEqual([SEOUL, SEOUL, VIRGINIA, null])
    expect([...misfitsOf(editor.present)]).toEqual([])
  })

  it('AC-13 마지막 요소가 떠난 리전은 사라지고, 되돌리면 클러스터의 설정까지 돌아온다. 다시 하면 또 사라진다', () => {
    const nodes = { ...TWO.regions[1].cluster.nodes, max: 7 }
    const alone: Architecture = {
      ...TWO,
      regions: [TWO.regions[0], { ...TWO.regions[1], cluster: { nodes } }],
      elements: TWO.elements.filter(({ id }) => !['virginia-alb', 'virginia-api'].includes(id)),
      connections: TWO.connections.filter(({ from, to }) => ![from, to].some((id) => ['virginia-alb', 'virginia-api'].includes(id))),
    }
    const { editor } = drag(alone, ['virginia-db'], 740, 100)
    expect(editor.present.regions.map(({ id }) => id)).toEqual([SEOUL])
    const undone = undo(editor)
    expect(undone.present).toBe(alone)
    expect(redo(undone).present.regions).toHaveLength(1)
  })

  it('AC-13 Route 53 이 두 리전에 이어져 있으면 이어진 것을 같은 리전으로 옮기지 못한다: 끌기 전 자리로 돌아간다', () => {
    const split = routedRegions()
    const { editor, landing } = drag(split, ['virginia-alb'], 420, 100)
    expect(landing).toBe('taken')
    expect(editor.present).toBe(split)
    expect(editor.past).toHaveLength(0)
  })

  it('AC-13 화살표 키로는 리전을 넘지 않는다: 몇 번을 눌러도 제 리전이고 틀이 어긋나지 않는다', () => {
    let editor = createEditor(TWO)
    let blocked = false
    for (let count = 0; count < 30; count += 1) {
      const next = nudge(editor, ['virginia-db'], 0, -20)
      editor = next.editor
      blocked ||= next.blocked
    }
    expect(blocked).toBe(true)
    expect(regionIn(editor.present, 'virginia-db')).toBe(VIRGINIA)
    expect([...misfitsOf(editor.present)]).toEqual([])
  })

  it('AC-14 리전의 틀끼리 겹치면 어긋난 것이다. 남의 리전의 블록이 틀 안에 있는 것도 그렇다', () => {
    const near = { ...TWO, elements: TWO.elements.map((element) => (element.id === 'seoul-db' ? { ...element, y: 200 } : element)) }
    expect([...misfitsOf(TWO)]).toEqual([])
    expect([...misfitsOf(near)]).toContain('r0|r1')
    const inside = { ...TWO, elements: TWO.elements.map((element) => (element.id === 'seoul-db' ? { ...element, y: 360 } : element)) }
    expect([...misfitsOf(inside)]).toContain('seoul-db>r1/region')
  })

  it('AC-14 리전의 틀끼리 겹치게 놓으면 가장 가까운 맞는 자리로 간다', () => {
    const [seoul] = regionFramesOf(TWO).map(({ frames }) => frames[0].rect)
    const { editor, landing } = drag(TWO, ['virginia-db'], 740, seoul.y + seoul.height - 40) // 두 틀의 사이
    expect(landing).toBe('moved')
    expect(regionIn(editor.present, 'virginia-db')).toBe(VIRGINIA)
    expect([...misfitsOf(editor.present)]).toEqual([])
    expect(find(editor.present, 'virginia-db').y).toBeLessThan(360)
  })

  it('AC-15 "정리"는 리전을 바꾸지 않고, 되돌리기 한 번에 돌아온다', () => {
    const messy = twentyInTwoRegions()
    const result = edit(createEditor(messy), { type: 'tidy' })
    if (!result.ok) throw new Error('정리는 늘 받는다')
    expect(result.editor.present.elements.map(regionIdOf)).toEqual(messy.elements.map(regionIdOf))
    expect(undo(result.editor).present).toBe(messy)
  })

  it('AC-13 장애를 건 리전이 비어 사라져도 되돌리면 장애까지 돌아온다(SPEC-020)', () => {
    const outage = { start: 60, length: 60 }
    const ids = ['virginia-alb', 'virginia-api', 'virginia-db']
    const broken = apply({ type: 'setOutage', region: VIRGINIA, outage }, TWO).architecture
    const { editor } = drag(broken, ids, 220, 100)
    expect(editor.present.regions.map(({ id }) => id)).toEqual([SEOUL])
    expect(undo(editor).present.regions[1]).toMatchObject({ id: VIRGINIA, outage })
  })

  it('AC-13 장애 중인 리전으로 끌어 넣으면 그 걸음부터 멈추고, 끌어 빼면 다시 처리한다(SPEC-020)', () => {
    const broken = apply({ type: 'setOutage', region: SEOUL, outage: { start: 60, length: null } }, TWO).architecture
    const flowOf = (state: SimState) => readResult(state).elements.get('virginia-api')?.outgoing
    const before = run(broken, 70 * ONE_SECOND)
    expect(flowOf(before)).toBeGreaterThan(0)

    const into = drag(broken, ['virginia-api'], 480, 100).editor.present
    expect(regionIn(into, 'virginia-api')).toBe(SEOUL)
    const stopped = run(into, 5 * ONE_SECOND, before)
    expect(flowOf(stopped)).toBe(0)

    const out = drag(into, ['virginia-api'], 480, 420).editor.present
    expect(regionIn(out, 'virginia-api')).toBe(VIRGINIA)
    expect(flowOf(run(out, 60 * ONE_SECOND, stopped))).toBeGreaterThan(0)
  })
})
