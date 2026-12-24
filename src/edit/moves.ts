// 옮기기 손동작 (SPEC-003 "옮기기와 고르기", "되돌리기", SPEC-009 "같이 옮기기"). 끌기 한 번, 화살표 키를 잇달아 누른 것은 한 단계다.
// 옮길 때마다 묶음을 열고(열려 있으면 그대로) 옮긴다. 묶음은 손동작이 끝날 때(놓기·포커스가 옮겨 감·고른 것이 바뀜) 화면이 endBatch 로 닫는다.
// ids 의 첫 요소가 기준이다: 손에 잡은(끄는·포커스가 있는) 블록이고, 그것이 20px 격자에 맞고 나머지는 같은 차이만큼 움직인다(명령 moveElements)
import { GRID } from './commands'
import { editInBatch, type Editor } from './editor'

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
  return moveBy(editor, ids, x - element.x, y - element.y)
}

// 지금 자리에서 dx, dy 만큼 옮긴다(화살표 키). 받지 않으면 편집 상태 그대로
export function moveBy(editor: Editor, ids: readonly string[], dx: number, dy: number): Editor {
  const result = editInBatch(editor, { type: 'moveElements', ids, dx, dy })
  return result.ok ? result.editor : editor
}

// 끌어온 블록을 놓은 연결에 끼운다(SPEC-015). 옮긴 것과 한 묶음이라 되돌리면 끌기 전으로 간다. 받지 않으면 편집 상태 그대로
export function insertMoved(editor: Editor, id: string, connection: string): Editor {
  const result = editInBatch(editor, { type: 'insertElement', connection, element: { id } })
  return result.ok ? result.editor : editor
}
