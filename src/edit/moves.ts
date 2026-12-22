// 옮기기 손동작 (SPEC-003 "옮기기와 고르기", "되돌리기"). 끌기 한 번, 화살표 키를 잇달아 누른 것은 한 단계다.
// 옮길 때마다 묶음을 열고(열려 있으면 그대로) 옮긴다. 묶음은 손동작이 끝날 때(놓기·블록을 떠남) 화면이 endBatch 로 닫는다
import { editInBatch, type Editor } from './editor'

// x, y 로 옮긴다(끌기: 포인터가 간 자리). 자리는 명령이 20px 격자에 맞춘다. 없는 요소면 편집 상태 그대로
export function moveTo(editor: Editor, id: string, x: number, y: number): Editor {
  const element = editor.present.elements.find((candidate) => candidate.id === id)
  if (!element) return editor
  return moveBy(editor, id, x - element.x, y - element.y)
}

// 지금 자리에서 dx, dy 만큼 옮긴다(화살표 키). 받지 않으면 편집 상태 그대로
export function moveBy(editor: Editor, id: string, dx: number, dy: number): Editor {
  const result = editInBatch(editor, { type: 'moveElements', ids: [id], dx, dy })
  return result.ok ? result.editor : editor
}
