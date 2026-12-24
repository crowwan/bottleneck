// 옮기기 손동작 (SPEC-003 "옮기기와 고르기", "되돌리기", SPEC-009 "같이 옮기기"). 끌기 한 번, 화살표 키를 잇달아 누른 것은 한 단계다.
// 옮길 때마다 묶음을 열고(열려 있으면 그대로) 옮긴다. 묶음은 손동작이 끝날 때(놓기·포커스가 옮겨 감·고른 것이 바뀜) 화면이 endBatch 로 닫는다.
// ids 의 첫 요소가 기준이다: 손에 잡은(끄는·포커스가 있는) 블록이고, 그것이 20px 격자에 맞고 나머지는 같은 차이만큼 움직인다(명령 moveElements)
// 끌기와 화살표 모두 구성도 틀이 어긋나는 곳에는 놓이지 않는다(SPEC-016): 끌기는 놓을 때 가장 가까운 맞는 자리로, 화살표는 그쪽의 다음 맞는 자리로 건너뛴다
import type { Architecture } from '../sim/architecture'
import { editInBatch, type Editor } from './editor'
import { fitToward, GRID, isAllKnown, misfitsOf, nearestFit } from './fit'
import type { Spot } from './footprint'

export type Nudge = { readonly dx: number; readonly dy: number }

// 화살표 키 한 번에 격자 한 칸(20px)
const NUDGES: ReadonlyMap<string, Nudge> = new Map([
  ['ArrowRight', { dx: GRID, dy: 0 }],
  ['ArrowLeft', { dx: -GRID, dy: 0 }],
  ['ArrowDown', { dx: 0, dy: GRID }],
  ['ArrowUp', { dx: 0, dy: -GRID }],
])

// 이 키(event.key)가 옮기는 만큼. 화살표가 아니면 null
export function nudgeOf(key: string): Nudge | null {
  return NUDGES.get(key) ?? null
}

// 첫 요소가 x, y 에 오게 모두 옮긴다(끌기: 포인터가 간 자리). 없는 요소가 섞이면 편집 상태 그대로
export function moveTo(editor: Editor, ids: readonly string[], x: number, y: number): Editor {
  const element = editor.present.elements.find((candidate) => candidate.id === ids[0])
  if (!element) return editor
  return shiftBy(editor, ids, x - element.x, y - element.y)
}

// 화살표 키: 지금 자리에서 dx, dy 만큼 옮긴다. 틀이 어긋나면 그쪽으로 가장 가까운 맞는 자리까지 건너뛴다.
// 그쪽 가까이에 맞는 자리가 없으면 옮기지 않는다(blocked)
export function nudge(editor: Editor, ids: readonly string[], dx: number, dy: number): { readonly editor: Editor; readonly blocked: boolean } {
  const known = misfitsOf(editor.present)
  const moved = shiftBy(editor, ids, dx, dy)
  if (isAllKnown(misfitsOf(moved.present), known)) return { editor: moved, blocked: false }
  const jump = fitToward(moved.present, ids, { x: dx, y: dy }, { known })
  if (jump === null) return { editor, blocked: true }
  return { editor: shiftBy(moved, ids, jump.x, jump.y), blocked: false }
}

// 끌던 것을 지금 자리에 놓으면 얼마나 옮겨지는가. null 이면 끌기 전 자리(before)로 돌아간다. 끄는 동안의 점선 네모도 이것을 그린다
export function landingOf(present: Architecture, before: Architecture, ids: readonly string[]): Spot | null {
  return nearestFit(present, ids, { known: misfitsOf(before) })
}

export type Landing = 'stayed' | 'moved' | 'returned'

// 끌던 것을 놓는다: 틀이 어긋나면 묶음째 가장 가까운 맞는 자리로, 가까이 없으면 끌기 전 자리로. 끌기의 묶음 안이라 되돌리면 끌기 전으로 간다
export function land(editor: Editor, ids: readonly string[]): { readonly editor: Editor; readonly landing: Landing } {
  const { batchStart: before, present } = editor
  if (before === null) return { editor, landing: 'stayed' }
  const shift = landingOf(present, before, ids)
  if (shift === null) return { editor: { ...editor, present: before }, landing: 'returned' }
  if (shift.x === 0 && shift.y === 0) return { editor, landing: 'stayed' }
  return { editor: shiftBy(editor, ids, shift.x, shift.y), landing: 'moved' }
}

// 받지 않으면 편집 상태 그대로
function shiftBy(editor: Editor, ids: readonly string[], dx: number, dy: number): Editor {
  const result = editInBatch(editor, { type: 'moveElements', ids, dx, dy })
  return result.ok ? result.editor : editor
}

// 끌어온 블록을 놓은 연결에 끼운다(SPEC-015). 옮긴 것과 한 묶음이라 되돌리면 끌기 전으로 간다. 받지 않으면 편집 상태 그대로
export function insertMoved(editor: Editor, id: string, connection: string): Editor {
  const result = editInBatch(editor, { type: 'insertElement', connection, element: { id } })
  return result.ok ? result.editor : editor
}
