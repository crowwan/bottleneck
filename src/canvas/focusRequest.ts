// 키보드로 만든 새 요소(＋ 판에서 고름 — SPEC-003 "놓으면서 잇는 ＋", 숫자 키로 놓음 · ⌘D 로 복제 — SPEC-009)의 블록으로 포커스를 넘기는 길.
// 판과 ＋ 는 앞 요소에 붙어 있어 고르면 사라진다. 새 블록은 React Flow 가 크기를 잴 때까지 숨겨져(visibility: hidden) 바로 포커스를 받지 못하므로,
// 새 요소 모양(ElementNode)이 그려질 때마다 자기 것인지 보고 포커스를 받으면 끝낸다
import { createContext } from 'react'

export type FocusRequest = {
  request(id: string): void // 이 요소의 블록에 포커스를 넘겨 달라
  isFor(id: string): boolean
  done(): void
}

export function createFocusRequest(): FocusRequest {
  let wanted: string | null = null
  return {
    request(id) {
      wanted = id
    },
    isFor: (id) => wanted === id,
    done() {
      wanted = null
    },
  }
}

export const FocusRequestContext = createContext<FocusRequest | null>(null)
