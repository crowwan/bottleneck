// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID, type Architecture } from '../sim/architecture'
import { BASELINE_BEFORE_FRAMES } from '../test/examplesBeforeFrames'
import { BLANK_ARCHITECTURE, EXAMPLES } from '../sim/examples'
import { seoulOnly } from '../sim/products'
import { nodesOf } from '../sim/testing'
import { validateArchitecture } from '../sim/validate'
import type { EditCommand } from './commands'
import {
  canRedo,
  canUndo,
  createEditor,
  edit,
  editInBatch,
  endBatch,
  HISTORY_LIMIT,
  redo,
  undo,
  type Editor,
  type EditResult,
} from './editor'

const BASE = BASELINE_BEFORE_FRAMES // 가로 200 · 세로 180 간격의 두 줄. 옮기기와 비키기의 숫자를 이 간격으로 잰다

function succeeded(result: EditResult) {
  if (!result.ok) throw new Error(`명령이 받아들여지지 않음: ${result.reason}`)
  return result
}

function apply(editor: Editor, command: EditCommand): Editor {
  return succeeded(edit(editor, command)).editor
}

function applyAll(editor: Editor, commands: readonly EditCommand[]): Editor {
  return commands.reduce(apply, editor)
}

// 묶음 안에서 고친다(끄는 동안). 묶음이 없으면 연다
function slide(editor: Editor, command: EditCommand): Editor {
  return succeeded(editInBatch(editor, command)).editor
}

function slideAll(editor: Editor, commands: readonly EditCommand[]): Editor {
  return commands.reduce(slide, editor)
}

function positionOf(architecture: Architecture, id: string) {
  const element = architecture.elements.find((candidate) => candidate.id === id)
  return element === undefined ? null : { x: element.x, y: element.y }
}

function ids(architecture: Architecture) {
  return {
    duration: 300,
    regions: seoulOnly(),
    elements: architecture.elements.map((element) => element.id),
    connections: architecture.connections.map((connection) => connection.id),
  }
}

// 지금 자리에서 dx, dy 만큼
function move(id: string, dx: number, dy: number): EditCommand {
  return { type: 'moveElements', ids: [id], dx, dy }
}

describe('SPEC-003 되돌리기 기록', () => {
  it('AC-26 처음에는 되돌릴 것도 다시 할 것도 없다', () => {
    const editor = createEditor(BASE)
    expect(editor.present).toBe(BASE)
    expect(canUndo(editor)).toBe(false)
    expect(canRedo(editor)).toBe(false)
  })

  it('AC-24 고칠 때마다 한 단계씩 되돌려지고, 다시 하기로 다시 된다', () => {
    const edited = applyAll(createEditor(BASE), [
      { type: 'addElement', kind: 'compute', x: 1000, y: 0 },
      move('api', 0, 400),
      { type: 'setSettings', id: 'user', change: { kind: 'source', settings: { requestsPerSecond: 900, shape: 'flat', location: 'korea' } } },
    ])
    const once = undo(edited)
    expect(once.present.elements.find((element) => element.id === 'user')?.settings).toEqual({ requestsPerSecond: 500, shape: 'flat', location: 'korea' })
    expect(positionOf(once.present, 'api')).toEqual({ x: 400, y: 400 })

    const thrice = undo(undo(once))
    expect(thrice.present).toBe(BASE)
    expect(canUndo(thrice)).toBe(false)
    expect(canRedo(thrice)).toBe(true)

    const redone = redo(redo(redo(thrice)))
    expect(redone.present).toEqual(edited.present)
    expect(canRedo(redone)).toBe(false)
  })

  it('SPEC-005 AC-12 모양 바꾸기와 길이 바꾸기가 각각 한 단계이고, 같은 길이를 다시 고르면 단계가 없다', () => {
    const edited = applyAll(createEditor(BASE), [
      { type: 'setSettings', id: 'user', change: { kind: 'source', settings: { requestsPerSecond: 500, shape: 'spike', location: 'korea' } } },
      { type: 'setDuration', duration: 600 },
      { type: 'setDuration', duration: 600 },
    ])
    expect(edited.past).toHaveLength(2)
    const once = undo(edited)
    expect(once.present.duration).toBe(300)
    expect(once.present.elements.find((element) => element.id === 'user')?.settings).toMatchObject({ shape: 'spike' })
    expect(undo(once).present).toBe(BASE)
  })

  it('되돌릴 것·다시 할 것이 없으면 되돌리기·다시 하기는 아무것도 바꾸지 않는다', () => {
    const editor = createEditor(BASE)
    expect(undo(editor)).toBe(editor)
    expect(redo(editor)).toBe(editor)
  })

  it('받지 않은 명령은 기록을 바꾸지 않고 이유를 돌려준다', () => {
    const editor = createEditor(BASE)
    expect(edit(editor, { type: 'connect', from: 'user', to: 'db' })).toEqual({ ok: false, reason: 'pairNotAllowed', field: null })
  })

  it('값이 그대로인 고침(같은 자리로 옮기기 등)은 단계를 만들지 않는다', () => {
    const editor = createEditor(BASE)
    const result = succeeded(edit(editor, move('api', 5, 3)))
    expect(result.editor).toBe(editor)
    expect(canUndo(result.editor)).toBe(false)
  })

  it('되돌린 뒤 새로 고치면 다시 하기의 기억이 사라진다', () => {
    const edited = applyAll(createEditor(BASE), [move('api', 0, 400), move('api', 0, 200)])
    const afterNewEdit = apply(undo(edited), move('db', 0, 600))
    expect(canRedo(afterNewEdit)).toBe(false)
    expect(positionOf(afterNewEdit.present, 'api')).toEqual({ x: 400, y: 400 })
  })

  it(`50 단계까지 기억한다(HISTORY_LIMIT = ${HISTORY_LIMIT})`, () => {
    const moves = Array.from({ length: 60 }, () => move('api', 0, 20))
    let editor = applyAll(createEditor(BASE), moves)
    let undone = 0
    while (canUndo(editor)) {
      editor = undo(editor)
      undone += 1
    }
    expect(undone).toBe(50)
    // 앞의 10 단계는 잊었으니 열 번째 옮긴 자리까지만 돌아간다
    expect(positionOf(editor.present, 'api')).toEqual({ x: 400, y: 200 })
  })
})

describe('SPEC-003 한 단계의 크기', () => {
  it('AC-25 끌기 한 번(묶음 시작~끝)은 사이의 바뀜이 몇 번이든 한 단계로 되돌려진다', () => {
    const dragging = slideAll(createEditor(BASE), [move('api', 20, 20), move('api', 20, 20), move('api', 20, 20)])
    expect(positionOf(dragging.present, 'api')).toEqual({ x: 460, y: 60 })

    const dropped = endBatch(dragging)
    expect(canUndo(dropped)).toBe(true)
    expect(undo(dropped).present).toBe(BASE)
    expect(canUndo(undo(dropped))).toBe(false)
  })

  it('AC-25 묶음 사이의 값은 기록에 쌓이지 않는다(묶음이 열린 동안에는 되돌릴 것이 늘지 않는다)', () => {
    const dragging = slide(createEditor(BASE), move('api', 20, 20))
    expect(dragging.past).toEqual([])
    expect(dragging.batchStart).toBe(BASE)
  })

  it('AC-25 같은 값으로 끝난 묶음은 단계를 만들지 않는다', () => {
    const dragged = endBatch(slideAll(createEditor(BASE), [move('api', 20, 20), move('api', -20, -20)]))
    expect(canUndo(dragged)).toBe(false)
    expect(dragged.present).toEqual(BASE)
  })

  it('묶음이 열린 채 한 단계 고치기(edit)가 오면 묶음을 먼저 닫는다: 묶음과 그 고치기는 따로 한 단계씩 되돌려진다', () => {
    // 화살표 키로 블록을 옮기던 중(묶음이 열림) 그 블록에서 Delete, 트래픽 슬라이더를 화살표로 움직이던 중 Delete 처럼
    const moved = slide(createEditor(BASE), move('api', 20, 20))

    const removed = apply(moved, { type: 'removeElements', ids: ['api'] })

    expect(removed.batchStart).toBeNull()
    expect(positionOf(undo(removed).present, 'api')).toEqual({ x: 420, y: 20 })
    expect(undo(undo(removed)).present).toBe(BASE)
  })

  it('묶음이 열린 채 되돌리면 묶음을 먼저 닫고 묶음 전으로 돌아간다', () => {
    const dragging = slide(createEditor(BASE), move('api', 20, 20))
    const undone = undo(dragging)
    expect(undone.present).toBe(BASE)
    expect(undone.batchStart).toBeNull()
    expect(canRedo(undone)).toBe(true)
  })

  it('AC-25 요소와 같이 지워진 연결은 한 단계로 되살아난다', () => {
    const removed = apply(createEditor(BASE), { type: 'removeElements', ids: ['api'] })
    expect(ids(removed.present).connections).toEqual(['c1', 'c4', 'c6', 'c7'])
    expect(undo(removed).present).toBe(BASE)
  })

  it('AC-25 ＋로 같이 생긴 요소와 연결은 한 단계로 되돌려진다', () => {
    const result = succeeded(edit(createEditor(BASE), { type: 'addConnected', from: 'cache', kind: 'db' }))
    expect(result.created).toEqual({ elementId: 'e8', connectionId: 'c9', duplicatedIds: [], regionId: null })
    expect(undo(result.editor).present).toBe(BASE)
  })
})

describe('SPEC-003 id 를 다시 쓰지 않는다', () => {
  it('AC-28 처음 세는 값은 처음 아키텍처의 e·c 번호 다음이다(기준 예시의 c1~c7 과 겹치지 않는다)', () => {
    const editor = createEditor(BASE)
    expect(editor.nextId).toBe(8)
    expect(succeeded(edit(editor, { type: 'connect', from: 'api', to: 'db' })).created.connectionId).toBe('c8')
  })

  it('AC-28 지운 요소의 id 는 새로 놓은 요소가 받지 않는다', () => {
    const add = { type: 'addElement', kind: 'compute', x: 1000, y: 0 } as const
    const placed = succeeded(edit(createEditor(BASE), add))
    const removed = apply(placed.editor, { type: 'removeElements', ids: ['e8'] })
    const again = succeeded(edit(removed, add))
    expect(placed.created.elementId).toBe('e8')
    expect(again.created.elementId).toBe('e9')
  })

  it('AC-28 되돌린 놓기의 id 도 다시 쓰지 않는다', () => {
    const add = { type: 'addElement', kind: 'compute', x: 1000, y: 0 } as const
    const placed = apply(createEditor(BASE), add)
    expect(succeeded(edit(undo(placed), add)).created.elementId).toBe('e9')
  })

  it('AC-28 되돌리기로 되살린 요소는 제 id 로 돌아온다', () => {
    const placed = apply(createEditor(BASE), { type: 'addElement', kind: 'compute', x: 1000, y: 0 })
    const removed = apply(placed, { type: 'removeElements', ids: ['e8'] })
    expect(ids(undo(removed).present).elements).toContain('e8')
    expect(ids(redo(undo(removed)).present).elements).not.toContain('e8')
  })
})

describe('SPEC-004 예시를 연 뒤 놓는 요소의 id', () => {
  // 예시를 열고 요소 하나를 놓은 뒤 ＋ 로 하나 더(요소와 연결이 같이 생긴다)
  function placeTwo(architecture: Architecture): Architecture {
    const placed = succeeded(edit(createEditor(architecture), { type: 'addElement', kind: 'compute', x: 1000, y: 600 }))
    const from = placed.created.elementId
    if (from === null) throw new Error('놓은 요소가 없다')
    return succeeded(edit(placed.editor, { type: 'addConnected', from, kind: 'db' })).editor.present
  }

  it('예시 아홉과 빈 캔버스에서 새로 놓은 요소·연결의 id 는 예시의 id 와 겹치지 않는다', () => {
    const opened = [...EXAMPLES.map((example) => ({ name: example.name, architecture: example.architecture })), { name: '빈 캔버스', architecture: BLANK_ARCHITECTURE }]
    for (const { name, architecture } of opened) {
      const after = placeTwo(architecture)
      const elementIds = after.elements.map((element) => element.id)
      const connectionIds = after.connections.map((connection) => connection.id)
      expect(after.elements.length, name).toBe(architecture.elements.length + 2)
      expect(new Set(elementIds).size, name).toBe(elementIds.length)
      expect(new Set(connectionIds).size, name).toBe(connectionIds.length)
      expect(validateArchitecture(after), name).toEqual([])
    }
  })

  it('불러온 파일의 id 가 e<n>·c<n> 모양이 아니어도(e01·이름 같은 id) 새로 놓은 요소·연결의 id 는 겹치지 않는다', () => {
    // 요소·연결 id 가 e<n>·c<n> 과 0 붙은 숫자·글자로 섞인 파일(앞에서부터 기준 예시의 요소·연결 자리에)
    const elementIds = ['e01', 'e9x', 'svc', 'e2', 'api-1', 'db', 'e05', 'w']
    const connectionIds = ['c3', 'c02', 'link-a', 'c03x', 'flow', 'c7', 'zz']
    const renamed = new Map(BASE.elements.map((element, index) => [element.id, elementIds[index]]))
    const idOf = (id: string): string => renamed.get(id) ?? id
    const file: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: BASE.elements.map((element) => ({ ...element, id: idOf(element.id) })),
      connections: BASE.connections.map((connection, index) => ({
        ...connection,
        id: connectionIds[index],
        from: idOf(connection.from),
        to: idOf(connection.to),
      })),
    }
    expect(validateArchitecture(file)).toEqual([])

    const after = placeTwo(file)
    const placedElements = after.elements.map((element) => element.id)
    const placedConnections = after.connections.map((connection) => connection.id)
    expect(after.elements).toHaveLength(file.elements.length + 2)
    expect(new Set(placedElements).size).toBe(placedElements.length)
    expect(new Set(placedConnections).size).toBe(placedConnections.length)
    expect(validateArchitecture(after)).toEqual([])
  })
})

describe('SPEC-008·SPEC-010 확장 방식·클러스터의 값 바꾸기와 되돌리기', () => {
  it.each<[string, EditCommand]>([
    ['파드 방식', { type: 'setScaleMethod', id: 'api', target: 'pods', method: 'queue' }],
    ['노드 방식', { type: 'setScaleMethod', target: 'nodes', region: FIRST_REGION_ID, method: 'clusterAutoscaler' }],
    ['클러스터의 값', { type: 'setNodes', region: FIRST_REGION_ID, nodes: { ...nodesOf(BASE), max: 20 } }],
  ])('AC-17·SPEC-010 AC-36 %s 을(를) 바꾼 것은 되돌리기 한 단계이고, 되돌리면 값이 모두 앞의 것이다', (_, command) => {
    const start = createEditor(BASE)
    const changed = apply(start, command)
    expect(changed.present).not.toEqual(BASE)
    const undone = undo(changed)
    expect(undone.present).toEqual(BASE)
    expect(canUndo(undone)).toBe(false)
    expect(redo(undone).present).toEqual(changed.present)
  })

  it('이미 그 방식인 것을 다시 고르면 되돌릴 단계가 생기지 않는다', () => {
    expect(canUndo(apply(createEditor(BASE), { type: 'setScaleMethod', id: 'api', target: 'pods', method: 'utilization' }))).toBe(false)
  })
})

describe('SPEC-009 여럿짜리 명령과 되돌리기 기록', () => {
  it('AC-15 여럿을 끄는 동안의 옮기기는 놓을 때 한 단계이고, 되돌리기 한 번에 모두 돌아온다', () => {
    const slideBoth: EditCommand = { type: 'moveElements', ids: ['api', 'queue'], dx: 20, dy: 40 }
    const dragged = endBatch(slideAll(createEditor(BASE), [slideBoth, slideBoth]))

    expect(positionOf(dragged.present, 'api')).toEqual({ x: 440, y: 80 })
    expect(positionOf(dragged.present, 'queue')).toEqual({ x: 440, y: 260 })
    expect(dragged.past).toHaveLength(1)
    expect(undo(dragged).present).toBe(BASE)
  })

  it('AC-17 같이 지운 요소와 닿은 연결은 되돌리기 한 번에 모두 살아난다', () => {
    const removed = apply(createEditor(BASE), { type: 'removeElements', ids: ['api', 'db'] })
    expect(removed.past).toHaveLength(1)
    expect(undo(removed).present).toBe(BASE)
  })

  it('AC-19 복제는 되돌리기 한 번에 없어지고, 되돌린 뒤 다시 복제해도 id 를 다시 쓰지 않는다', () => {
    const duplicate: EditCommand = { type: 'duplicate', ids: ['api', 'cache'] }
    const first = succeeded(edit(createEditor(BASE), duplicate))
    expect(first.created.duplicatedIds).toEqual(['e8', 'e9'])
    expect(first.editor.past).toHaveLength(1)

    const undone = undo(first.editor)
    expect(undone.present).toBe(BASE)
    // 요소 둘(e8·e9)과 연결 하나(c10)를 썼다
    expect(succeeded(edit(undone, duplicate)).created.duplicatedIds).toEqual(['e11', 'e12'])
  })
})
