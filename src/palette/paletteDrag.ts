// 놓기 줄에서 끄는 동작의 상태 (SPEC-003 "요소 놓기"). React·브라우저를 모르는 작은 저장소다.
// - 누른 뒤 포인터가 문턱(DRAG_THRESHOLD)만큼 움직여야 끌기가 된다. 그 아래는 누르기(뒤따르는 click 으로 가운데에 놓기)
// - 끄는 동안의 요소(ghost)는 끌기가 된 뒤에만 있고, 생기고·움직이고·사라질 때 구독한 쪽에 알린다
// - 끌기가 끝나면(놓음·Esc) 브라우저가 이어 보내는 click 을 한 번 삼킨다(놓기 줄의 단추가 누르기로 받지 않게)
import type { Kind } from '../sim/architecture'

// 누르기와 끌기를 가르는 포인터 거리(화면 px). 손이 조금 떨려도 누르기로 친다
export const DRAG_THRESHOLD = 6

// 끄는 중인 종류와 포인터의 화면 자리
// inserting: 지금 놓으면 연결에 끼워진다(SPEC-015)
export type Ghost = { readonly kind: Kind; readonly x: number; readonly y: number; readonly inserting?: boolean }

export type PaletteDrag = {
  subscribe(listener: () => void): () => void
  getGhost(): Ghost | null
  // 종류 단추에서 포인터를 누름
  press(kind: Kind, x: number, y: number): void
  move(x: number, y: number): void
  // 지금 자리에 놓으면 연결에 끼워지는가. 움직이면 풀리므로 움직일 때마다 알린다
  setInserting(inserting: boolean): void
  // 포인터를 뗌. 끌고 있었으면 놓을 종류와 자리, 누르기였거나 그만둔 뒤면 null
  release(): Ghost | null
  // Esc: 그만둔다. 뒤따르는 뗌·click 은 아무것도 놓지 않는다
  cancel(): void
  // 지금 온 click 이 끌기 뒤에 오는 것인가(그러면 놓기로 치지 않는다). 한 번 물으면 지워진다
  takeClick(): boolean
}

export function createPaletteDrag(): PaletteDrag {
  let pressed: { kind: Kind; x: number; y: number } | null = null
  let ghost: Ghost | null = null
  let swallowClick = false
  const listeners = new Set<() => void>()

  function setGhost(next: Ghost | null): void {
    if (next === ghost) return
    ghost = next
    for (const listener of listeners) listener()
  }

  function finish(): void {
    if (pressed === null) return
    if (ghost !== null) swallowClick = true
    pressed = null
    setGhost(null)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getGhost: () => ghost,
    press(kind, x, y) {
      pressed = { kind, x, y }
      swallowClick = false
      setGhost(null)
    },
    move(x, y) {
      if (pressed === null) return
      if (ghost === null && Math.hypot(x - pressed.x, y - pressed.y) < DRAG_THRESHOLD) return
      setGhost({ kind: pressed.kind, x, y })
    },
    setInserting(inserting) {
      if (ghost !== null && inserting) setGhost({ ...ghost, inserting })
    },
    release() {
      const dropped = ghost
      finish()
      return dropped
    },
    cancel() {
      if (pressed === null) return
      finish()
      // 문턱 안에서 그만두어도 뒤따르는 click 은 놓지 않는다
      swallowClick = true
    },
    takeClick() {
      const swallowed = swallowClick
      swallowClick = false
      return swallowed
    },
  }
}
