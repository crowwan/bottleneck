// 숫자·글자 칸의 초안 규칙 하나 (SPEC-002 트래픽 숫자 칸, SPEC-003 설정 패널의 이름·숫자 칸).
// 치는 동안은 칸에만 두고(1, 12, 120 이 계산에 들어가지 않게) Enter·칸을 떠날 때 받는 쪽에 넘긴다.
// 받지 않으면: Enter 는 친 글자를 두고 알림을 보이고(고칠 수 있게), 칸을 떠나면 앞 값으로 돌아간다.
// 알릴 것이 없는 거절(빈 칸)은 Enter 에서도 앞 값으로. Esc 는 친 글자를 버린다
import { useState } from 'react'

// 칸 하나가 받는 값과 처리기(설정 패널의 칸 부품 src/panel/fields 와 트래픽 숫자 칸이 쓴다)
export type FieldText = {
  text: string // 칸에 보이는 글자
  alert?: string | null // 칸 아래 알림 한 줄(받는 범위, "노드 최소는 노드 최대보다 클 수 없습니다")
  onTextChange(text: string): void
  onCommit(): void // Enter 를 누를 때. onLeave 가 없으면 칸을 떠날 때도
  onLeave?(): void // 칸을 떠날 때(받지 않는 값이면 앞 값으로 돌아가는 쪽)
  onCancel?(): void // Esc
}

// 받는 쪽의 답. 받지 않으면 칸 아래에 보일 알림(없으면 null)
export type DraftResult = { readonly ok: true } | { readonly ok: false; readonly alert: string | null }

// shown: 지금 값의 글자(치는 중이 아닐 때 칸에 보인다). commit: 친 글자를 받아 반영하고 답한다
export function useDraft(shown: string, commit: (text: string) => DraftResult): FieldText {
  // 치는 중의 글자. null 이면 지금 값을 보인다
  const [draft, setDraft] = useState<string | null>(null)
  const [alert, setAlert] = useState<string | null>(null)

  function clear(): void {
    setDraft(null)
    setAlert(null)
  }

  function finish(leaving: boolean): void {
    if (draft === null || draft === shown) return clear()
    const result = commit(draft)
    if (!result.ok && result.alert !== null && !leaving) return setAlert(result.alert)
    clear()
  }

  return {
    text: draft ?? shown,
    alert,
    onTextChange(text) {
      setDraft(text)
      setAlert(null)
    },
    onCommit: () => finish(false),
    onLeave: () => finish(true),
    onCancel: clear,
  }
}
