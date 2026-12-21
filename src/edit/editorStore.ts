// 화면이 편집 상태(Editor)를 받는 작은 저장소. React 를 모른다(화면은 useSyncExternalStore 로 읽는다).
// 고친 아키텍처는 화면에 알리기 전에 onPresent(계산 고리)에 먼저 넘긴다. 그래서 새 요소의 블록이 그려질 때
// 계산 고리는 이미 그 요소를 알고, 블록 값은 걸음 전이라도 처음 값(들어오는 것 없음)이다(SPEC-003 기술 메모)
import type { Architecture } from '../sim/architecture'
import type { Editor } from './editor'

export type EditorStore = {
  subscribe(listener: () => void): () => void
  get(): Editor
  // 지금의 편집 상태로 다음 상태를 만든다(같은 이벤트 안에서 여러 번 불러도 늘 마지막 값에서 이어진다)
  update(change: (editor: Editor) => Editor): void
}

export function createEditorStore(initial: Editor, onPresent: (architecture: Architecture) => void): EditorStore {
  let editor = initial
  const listeners = new Set<() => void>()

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => editor,
    update(change) {
      const next = change(editor)
      if (next === editor) return
      const presentChanged = next.present !== editor.present
      editor = next
      if (presentChanged) onPresent(next.present)
      for (const listener of listeners) listener()
    },
  }
}
