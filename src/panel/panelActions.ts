// 설정 패널이 아키텍처를 고치는 길 (SPEC-003 "설정 패널: 요소"). 모두 src/edit 의 명령으로 고치고 편집 상태 저장소에 넣는다.
// 받지 않은 명령은 이유를 돌려줘 패널이 알림 문장을 붙인다(최소 > 최대 같은 규칙은 검사 한 곳에만 있다)
import type { DraftResult } from '../controls/useDraft'
import type { EditCommand, RejectReason } from '../edit/commands'
import { edit, editInBatch, endBatch, type Editor, type EditResult } from '../edit/editor'
import type { EditorStore } from '../edit/editorStore'
import { getLanguage } from '../language/language'

export type EditOutcome = { readonly ok: true } | { readonly ok: false; readonly reason: RejectReason }

export type PanelActions = {
  edit(command: EditCommand): EditOutcome // 숫자 칸·이름·제품·켬/끔: 한 단계
  slide(command: EditCommand): void // 슬라이더를 움직이는 동안: 묶음을 열고 바로 반영
  settle(): void // 슬라이더를 놓음·떠남: 묶음을 닫아 한 단계로
}

export function createPanelActions(store: EditorStore): PanelActions {
  // 저장소의 update 는 바로 돈다. 그 안에서 명령의 답을 받아 둔다
  function applyWith(apply: (editor: Editor, command: EditCommand) => EditResult, command: EditCommand): EditOutcome {
    let outcome: EditOutcome = { ok: true }
    store.update((editor) => {
      const result = apply(editor, command)
      if (result.ok) return result.editor
      outcome = { ok: false, reason: result.reason }
      return editor
    })
    return outcome
  }

  return {
    // 제품을 바꾸면 이름이 새로 생길 수 있다(SPEC-021)
    edit: (command) => applyWith((editor, next) => edit(editor, next, getLanguage()), command),
    slide(command) {
      applyWith(editInBatch, command)
    },
    settle() {
      store.update(endBatch)
    },
  }
}

// 명령의 답 → 칸의 답. 받지 않았으면 이유에 맞는 알림(null 이면 알림 없이 떠날 때 앞 값으로)
export function accepted(outcome: EditOutcome, alertOf: (reason: RejectReason) => string | null): DraftResult {
  return outcome.ok ? { ok: true } : { ok: false, alert: alertOf(outcome.reason) }
}
