// @vitest-environment node
// 옮기기 손동작(끌기 한 번, 화살표 키를 잇달아 누름)이 되돌리기 기록에 한 단계로 쌓이는가
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { canUndo, createEditor, endBatch, type Editor } from './editor'
import { moveTo, nudge } from './moves'

function positionOf(editor: Editor, id: string): { x: number; y: number } {
  const element = editor.present.elements.find((candidate) => candidate.id === id)
  if (!element) throw new Error(`없는 요소: ${id}`)
  return { x: element.x, y: element.y }
}

describe('SPEC-003 놓고 잇기 — 옮기기 손동작과 되돌리기 기록', () => {
  it('AC-8 끄는 동안 여러 번 옮겨도 놓을 때(endBatch) 한 단계만 쌓이고, 자리는 20px 격자다', () => {
    let editor = createEditor(BASELINE_ARCHITECTURE)
    const start = positionOf(editor, 'api')

    editor = moveTo(editor, ['api'], start.x + 7, start.y + 3)
    editor = moveTo(editor, ['api'], start.x + 33, start.y + 18)
    editor = moveTo(editor, ['api'], start.x + 47, start.y + 61)
    // 끄는 동안에는 기록에 쌓이지 않는다
    expect(editor.past).toHaveLength(0)
    expect(positionOf(editor, 'api')).toEqual({ x: start.x + 40, y: start.y + 60 })

    editor = endBatch(editor)
    expect(editor.past).toHaveLength(1)
    expect(editor.past[0]).toBe(BASELINE_ARCHITECTURE)
    expect(canUndo(editor)).toBe(true)
  })

  it('AC-8 고른 블록을 화살표 키로 세 번 옮기면 60px 가고, 블록을 떠날 때(endBatch) 한 단계다', () => {
    let editor = createEditor(BASELINE_ARCHITECTURE)
    const start = positionOf(editor, 'db')

    editor = nudge(editor, ['db'], 20, 0).editor
    editor = nudge(editor, ['db'], 20, 0).editor
    editor = nudge(editor, ['db'], 0, 20).editor
    expect(positionOf(editor, 'db')).toEqual({ x: start.x + 40, y: start.y + 20 })
    expect(editor.past).toHaveLength(0)

    editor = endBatch(editor)
    expect(editor.past).toHaveLength(1)
    expect(canUndo(editor)).toBe(true)
  })

  it('AC-8 제자리로 끌어 놓으면 단계가 생기지 않는다', () => {
    let editor = createEditor(BASELINE_ARCHITECTURE)
    const start = positionOf(editor, 'api')

    editor = moveTo(editor, ['api'], start.x + 40, start.y)
    editor = moveTo(editor, ['api'], start.x + 4, start.y - 6)
    editor = endBatch(editor)

    expect(positionOf(editor, 'api')).toEqual(start)
    expect(editor.past).toHaveLength(0)
    expect(canUndo(editor)).toBe(false)
  })

  it('SPEC-009 AC-15 여럿을 끌면 첫 요소가 포인터가 간 자리의 격자로, 나머지는 같은 만큼 움직이고 한 단계다', () => {
    let editor = createEditor(BASELINE_ARCHITECTURE)
    const [api, queue] = [positionOf(editor, 'api'), positionOf(editor, 'queue')]

    editor = moveTo(editor, ['queue', 'api'], queue.x + 7, queue.y + 3)
    editor = moveTo(editor, ['queue', 'api'], queue.x + 47, queue.y - 33)
    editor = endBatch(editor)

    expect(positionOf(editor, 'queue')).toEqual({ x: queue.x + 40, y: queue.y - 40 })
    expect(positionOf(editor, 'api')).toEqual({ x: api.x + 40, y: api.y - 40 })
    expect(editor.past).toEqual([BASELINE_ARCHITECTURE])
  })

  it('없는 요소를 옮기라고 하면 편집 상태가 그대로다(묶음도 열지 않는다)', () => {
    const editor = createEditor(BASELINE_ARCHITECTURE)

    expect(moveTo(editor, ['nowhere'], 0, 0)).toBe(editor)
    expect(nudge(editor, ['nowhere'], 20, 0).editor).toBe(editor)
    expect(nudge(editor, ['db', 'nowhere'], 20, 0).editor).toBe(editor)
    expect(moveTo(editor, [], 0, 0)).toBe(editor)
  })
})
