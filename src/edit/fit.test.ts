// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KINDS, type Architecture, type Kind } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { BLANK_ARCHITECTURE, EXAMPLES } from '../sim/examples'
import { createElement, type ProductId } from '../sim/products'
import { BASELINE_BEFORE_FRAMES } from '../test/examplesBeforeFrames'
import { applyCommand, type EditCommand } from './commands'
import { createEditor, edit, endBatch, undo, type Editor } from './editor'
import { misfitsOf, nearestFit, REACH } from './fit'
import { overlaps } from './footprint'
import { land, moveTo, nudge } from './moves'

const at = (product: ProductId, x: number, y: number, id: string = product) => createElement(product, { id, name: '가', x, y })
const layoutOf = (...elements: ReturnType<typeof at>[]) => ({ elements, connections: [] })
const misfits = (...elements: ReturnType<typeof at>[]) => [...misfitsOf(layoutOf(...elements))].sort()

function placeOf({ elements }: Architecture, id: string | null) {
  const found = elements.find((element) => element.id === id)
  if (!found) throw new Error(`${String(id)} 가 없다`)
  return { x: found.x, y: found.y }
}

function run(editor: Editor, command: EditCommand) {
  const result = edit(editor, command)
  if (!result.ok) throw new Error(result.reason)
  return result
}

// 그 블록과 겹친 블록들의 id
function crowdedBy(architecture: Architecture, id: string | null): string[] {
  const placed = placeOf(architecture, id)
  return architecture.elements.filter((element) => element.id !== id && overlaps(element, placed)).map((element) => element.id)
}

// 끌어 놓기 한 번
function dragTo(editor: Editor, ids: readonly string[], x: number, y: number) {
  const landed = land(moveTo(editor, ids, x, y), ids)
  return { editor: endBatch(landed.editor), landing: landed.landing }
}

describe('SPEC-016 맞는 자리 — 어긋남', () => {
  it('① 남의 블록이 틀 안에 들어 있으면 어긋난다: 사용자가 리전 안, SQS 가 VPC 안, 다른 종류가 클러스터 틀 안', () => {
    expect(misfits(at('alb', 0, 0), at('user', 0, 200), at('rdsSmall', 200, 200))).toContain('user>r0/region')
    expect(misfits(at('alb', 0, 0), at('rdsSmall', 400, 0), at('sqs', 200, 0))).toEqual(['sqs>r0/vpc'])
    expect(misfits(at('eks', 0, 0, 'a'), at('eks', 0, 400, 'b'), at('lambda', 0, 200))).toEqual(['lambda>r0/cluster'])
  })

  it('② 나란한 틀끼리 겹치면 어긋난다: 서브넷끼리(블록은 서로의 틀 밖이어도), 클러스터 틀과 Lambda. 맞닿은 것은 아니다', () => {
    // 블록의 틀은 폭 156(116 + 20 × 2)
    expect(misfits(at('alb', 0, 0), at('rdsSmall', 155, 0))).toEqual(['r0/public|data'])
    expect(misfits(at('alb', 0, 0), at('rdsSmall', 156, 0))).toEqual([])
    expect(misfits(at('eks', 0, 0), at('lambda', 0, 160))).toEqual(['lambda>r0/cluster'])
    expect(misfits(at('eks', 0, 0), at('lambda', 0, 180))).toEqual([])
  })
})

describe('SPEC-016 맞는 자리 — 끌어 놓기', () => {
  const editor = createEditor(BASELINE_ARCHITECTURE)

  it('AC-11 DB 를 퍼블릭 서브넷의 틀 안에 놓으면 가장 가까운 맞는 자리로 가고 틀이 어긋나지 않는다', () => {
    const alb = placeOf(BASELINE_ARCHITECTURE, 'alb')
    const { editor: dropped, landing } = dragTo(editor, ['db'], alb.x, alb.y)
    expect(landing).toBe('moved')
    expect([...misfitsOf(dropped.present)]).toEqual([])
    // 데이터 서브넷은 프라이빗 서브넷(오른쪽 끝 678)의 오른쪽에서 시작하고, 캐시(740, 0)와 겹치지 않는다
    expect(placeOf(dropped.present, 'db')).toEqual({ x: 700, y: 160 })
  })

  it('맞는 자리에 놓으면 그대로다. 블록끼리 겹쳐도 옮기지 않는다(SPEC-003)', () => {
    const cache = placeOf(BASELINE_ARCHITECTURE, 'cache')
    const { editor: dropped, landing } = dragTo(editor, ['db'], cache.x + 40, cache.y)
    expect(landing).toBe('stayed')
    expect(placeOf(dropped.present, 'db')).toEqual({ x: cache.x + 40, y: cache.y })
  })

  it('AC-13 여럿은 묶음째로 같은 만큼 옮겨진다', () => {
    const cache = placeOf(BASELINE_ARCHITECTURE, 'cache')
    const { editor: dropped, landing } = dragTo(editor, ['cache', 'db'], cache.x - 200, cache.y + 40)
    expect(landing).toBe('moved')
    expect([...misfitsOf(dropped.present)]).toEqual([])
    const [cacheNow, dbNow] = [placeOf(dropped.present, 'cache'), placeOf(dropped.present, 'db')]
    expect([dbNow.x - cacheNow.x, dbNow.y - cacheNow.y]).toEqual([200, 0])
    expect(cacheNow).not.toEqual(cache)
  })

  it('AC-13 맞는 자리가 블록 여섯의 폭 안에 없으면 끌기 전 자리로 돌아가고 기록에 쌓이지 않는다', () => {
    const { editor: dropped, landing } = dragTo(editor, ['db'], -400, 0)
    expect(landing).toBe('returned')
    expect(dropped.present).toEqual(BASELINE_ARCHITECTURE)
    expect(dropped.past).toHaveLength(0)
    expect(REACH).toBe(696)
  })

  it('AC-15 옮겨 놓인 것까지 되돌리기 한 단계다', () => {
    const { editor: dropped } = dragTo(editor, ['db'], 220, 0)
    expect(dropped.past).toHaveLength(1)
    expect(undo(dropped).present).toBe(BASELINE_ARCHITECTURE)
  })

  it('전에 저장해 이미 어긋난 문서에서는 새로 생긴 어긋남만 고친다', () => {
    const old = createEditor(BASELINE_BEFORE_FRAMES)
    const known = misfitsOf(BASELINE_BEFORE_FRAMES)
    expect(known.size).toBeGreaterThan(0)
    expect(dragTo(old, ['db'], 840, 0).landing).toBe('stayed')
    const { editor: dropped } = dragTo(old, ['user'], 420, 40)
    expect([...misfitsOf(dropped.present)].filter((misfit) => !known.has(misfit))).toEqual([])
  })
})

describe('SPEC-016 맞는 자리 — 화살표', () => {
  it('틀이 어긋나는 자리는 그쪽의 다음 맞는 자리로 건너뛴다', () => {
    // 작업 처리를 위로 한 칸 옮기면 클러스터 틀에 걸친다. 클러스터 위쪽까지 건너뛴다
    const { editor: moved, blocked } = nudge(createEditor(BASELINE_ARCHITECTURE), ['worker'], 0, -20)
    expect(blocked).toBe(false)
    expect(placeOf(moved.present, 'worker')).toEqual({ x: 480, y: -180 })
    expect([...misfitsOf(moved.present)]).toEqual([])
  })

  it('그쪽 가까이에 맞는 자리가 없으면 움직이지 않는다', () => {
    const editor = createEditor({ ...BASELINE_ARCHITECTURE, elements: BASELINE_ARCHITECTURE.elements.map((element) => (element.id === 'user' ? { ...element, x: 40 } : element)) })
    const before = placeOf(editor.present, 'user')
    const result = nudge(editor, ['user'], 20, 0)
    expect(result.blocked).toBe(true)
    expect(placeOf(result.editor.present, 'user')).toEqual(before)
  })
})

describe('SPEC-016 맞는 자리 — 놓기 조각과 이어 놓기', () => {
  const home = (kind: Kind): EditCommand => ({ type: 'addAtHome', kind, x: 300, y: 200 })

  it('AC-10 빈 캔버스에서 사용자 · 로드 밸런서 · 컴퓨트 · DB 를 차례로 놓으면 틀이 어긋나지 않고 왼쪽에서 오른쪽 한 줄이다', () => {
    let editor = createEditor(BLANK_ARCHITECTURE)
    for (const kind of ['source', 'loadBalancer', 'compute', 'db'] as const) {
      editor = run(editor, home(kind)).editor
      expect([...misfitsOf(editor.present)], kind).toEqual([])
    }
    const { elements } = editor.present
    expect(elements[0]).toMatchObject({ x: 300, y: 200 })
    expect(elements.map(({ y }) => y)).toEqual([200, 200, 200, 200])
    expect(elements.map(({ x }) => x)).toEqual(elements.map(({ x }) => x).sort((a, b) => a - b))
  })

  it('제 틀에 블록이 있으면 마지막 블록 아래에, 큐는 VPC 아래에 놓인다', () => {
    let editor = createEditor(BLANK_ARCHITECTURE)
    for (const kind of ['loadBalancer', 'loadBalancer', 'compute', 'queue'] as const) editor = run(editor, home(kind)).editor
    const [first, second, , queue] = editor.present.elements
    expect(second).toMatchObject({ x: first.x, y: first.y + 180 })
    expect(queue.y).toBeGreaterThan(second.y + 140)
    expect([...misfitsOf(editor.present)]).toEqual([])
  })

  it.each([
    ['흐름의 차례로 놓고 더 놓기', ['source', 'loadBalancer', 'compute', 'cache', 'db', 'queue', 'compute', 'externalApi', 'db', 'cache', 'queue', 'loadBalancer', 'compute']],
    ['뒤에서부터', ['externalApi', 'db', 'cache', 'queue', 'compute', 'loadBalancer', 'source']],
    ['섞어서', ['queue', 'db', 'externalApi', 'compute', 'cache', 'source', 'loadBalancer']],
  ] as const)('다른 블록을 밀지 않고도 틀이 어긋나지 않는다: %s', (_, kinds) => {
    let editor = createEditor(BLANK_ARCHITECTURE)
    for (const kind of kinds) editor = run(editor, home(kind)).editor
    expect([...misfitsOf(editor.present)]).toEqual([])
  })

  it('AC-14 이어 놓은 요소가 제 틀 안에 놓인다: 앞 요소의 오른쪽 한 칸이 맞으면 거기, 아니면 제 틀의 곁', () => {
    let result = run(createEditor(BLANK_ARCHITECTURE), home('source'))
    for (const kind of ['loadBalancer', 'compute', 'cache', 'db'] as const) {
      const from = result.created.elementId ?? ''
      result = run(result.editor, { type: 'addConnected', from, kind })
      expect([...misfitsOf(result.editor.present)], kind).toEqual([])
    }
    const xs = result.editor.present.elements.map(({ x }) => x)
    expect(xs.slice(0, 2)).toEqual([300, 500]) // 사용자의 오른쪽 한 칸
    expect(xs[2]).toBeGreaterThan(xs[1] + 200) // 한 칸은 퍼블릭 서브넷과 겹친다
    expect(new Set(result.editor.present.elements.map(({ y }) => y)).size).toBe(1)
  })

  it('끌어다 놓은 새 요소도 어긋나면 옮겨 놓이고, 가까이에 맞는 자리가 없으면 제 틀의 곁에 놓인다. 되돌리기는 한 단계다(AC-15)', () => {
    for (const [x, y] of [[220, 0], [-600, 0]]) {
      const { editor } = run(createEditor(BASELINE_ARCHITECTURE), { type: 'addElement', kind: 'db', x, y })
      expect([...misfitsOf(editor.present)]).toEqual([])
      expect(undo(editor).present).toBe(BASELINE_ARCHITECTURE)
    }
  })

  it('끌어온 블록을 끼우면, 놓은 자리에서 이미 틀이 어긋나 있어도 맞는 자리에 온다', () => {
    const loose = { ...BASELINE_ARCHITECTURE, elements: [...BASELINE_ARCHITECTURE.elements, at('elasticache', 620, 0, 'loose')] }
    expect(misfitsOf(loose).size).toBeGreaterThan(0)
    const result = applyCommand({ ...loose, connections: loose.connections.map((each) => (each.id === 'c3' ? { ...each, to: 'db' } : each)) }, { type: 'insertElement', connection: 'c3', element: { id: 'loose' } }, 100)
    if (!result.ok) throw new Error(result.reason)
    expect([...misfitsOf(result.architecture)]).toEqual([])
  })

  it('끼워 넣은 요소와 복제한 요소도 제 틀 안에 놓인다', () => {
    for (const command of [
      { type: 'insertElement', connection: 'c2', element: { kind: 'compute' } },
      { type: 'insertElement', connection: 'c1', element: { kind: 'loadBalancer' } },
      { type: 'duplicate', ids: ['alb'] },
      { type: 'duplicate', ids: ['cache', 'db'] },
    ] as const) {
      const result = applyCommand(BASELINE_ARCHITECTURE, command, 100)
      if (!result.ok) throw new Error(result.reason)
      expect([...misfitsOf(result.architecture)], JSON.stringify(command)).toEqual([])
    }
  })

  it('큐에서 꺼내는 연결에 끼운 컴퓨트가 뒤 블록에 겹치지 않는다: 사이에도 가까이에도 자리가 없어 제 틀의 곁으로 간다', () => {
    const result = applyCommand(BASELINE_ARCHITECTURE, { type: 'insertElement', connection: 'c6', element: { kind: 'compute' } }, 100)
    if (!result.ok) throw new Error(result.reason)
    expect(crowdedBy(result.architecture, result.created.elementId)).toEqual([])
    expect([...misfitsOf(result.architecture)]).toEqual([])
    expect(placeOf(result.architecture, result.created.elementId)).toEqual({ x: 480, y: -160 }) // API 서버의 위
  })

  it('둘레가 다 막혀 맞는 자리가 없으면 틀이 어긋난 채 놓이지만 다른 블록에 겹치지는 않는다', () => {
    // SQS 의 자리(VPC 의 아래, 넣는 요소보다 왼쪽)에 틀 밖의 것 둘이 있다. 어디에 놓아도 리전 틀이 둘 가운데 하나를 품는다
    const blocked: Architecture = { ...BLANK_ARCHITECTURE, elements: [at('externalAi', 0, 900), at('eks', 400, 720), at('user', 200, 900)] }
    const result = run(createEditor(blocked), home('queue'))
    expect(crowdedBy(result.editor.present, result.created.elementId)).toEqual([])
  })

  // 새 블록이 생기는 네 길 모두. 예시마다 할 수 있는 것을 다 해 본다
  it.each(EXAMPLES.map(({ name, architecture }) => [name, architecture] as const))('"%s"에 끼우거나 이어 놓거나 눌러 놓거나 복제한 새 블록은 어떤 블록과도 겹치지 않고 틀도 어긋나지 않는다', (_, architecture) => {
    const { elements, connections } = architecture
    const commands: readonly EditCommand[] = [
      ...KINDS.map((kind): EditCommand => ({ type: 'addAtHome', kind, x: 0, y: 0 })),
      ...elements.map(({ id }): EditCommand => ({ type: 'duplicate', ids: [id] })),
      ...elements.flatMap(({ id }) => KINDS.map((kind): EditCommand => ({ type: 'addConnected', from: id, kind }))),
      ...connections.flatMap(({ id }) => KINDS.map((kind): EditCommand => ({ type: 'insertElement', connection: id, element: { kind } }))),
    ]
    const bad: string[] = []
    let inserted = 0
    for (const command of commands) {
      const result = applyCommand(architecture, command, 100)
      if (!result.ok) continue // 이을 수 없는 종류
      const { elementId, duplicatedIds } = result.created
      const wrong = [...crowdedBy(result.architecture, elementId ?? duplicatedIds[0]), ...misfitsOf(result.architecture)]
      if (wrong.length > 0) bad.push([JSON.stringify(command), ...wrong].join(' '))
      if (command.type === 'insertElement') inserted += 1
    }
    expect(bad).toEqual([])
    expect(inserted).toBeGreaterThan(0)
  })

  it('gap 을 주면 그만큼 떨어진 자리를 찾는다', () => {
    const layout = layoutOf(at('alb', 0, 0), at('rdsSmall', 100, 0))
    expect(nearestFit(layout, ['rdsSmall'], { known: new Set() })).toEqual({ x: 60, y: 0 })
    expect(nearestFit(layout, ['rdsSmall'], { known: new Set(), gap: { x: 32, y: 0 } })).toEqual({ x: 100, y: 0 })
  })
})
