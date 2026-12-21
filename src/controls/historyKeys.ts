// 되돌리기·다시 하기 단축키 (SPEC-003 "되돌리기"). 어떤 키인가와, 지금 받는가(포인터를 누른 손동작 중이 아닌가)
//   되돌리기 ⌘Z / Ctrl+Z, 다시 하기 ⇧⌘Z / Ctrl+Shift+Z / Ctrl+Y
// 손동작 중(블록·슬라이더를 끄는 중, 붙는 자리에서 잇는 중, 놓기 줄에서 끄는 중)에는 받지 않는다:
// 끄는 동안의 묶음·잇는 중에 구해 둔 이을 수 있는 블록이 되돌린 아키텍처와 어긋나지 않게
export type HistoryKey = 'undo' | 'redo'

type Keys = { readonly key: string; readonly metaKey: boolean; readonly ctrlKey: boolean; readonly shiftKey: boolean; readonly altKey: boolean }

export function historyKeyOf({ key, metaKey, ctrlKey, shiftKey, altKey }: Keys): HistoryKey | null {
  if (altKey || !(metaKey || ctrlKey)) return null
  const letter = key.toLowerCase()
  if (letter === 'z') return shiftKey ? 'redo' : 'undo'
  if (letter === 'y' && ctrlKey && !shiftKey) return 'redo'
  return null
}

export type PointerHeld = {
  now(): boolean // 포인터를 누르고 있는가
  stop(): void
}

// 포인터를 누르고 있는지 창에서 본다(캡처 단계라 누른 곳이 이벤트를 멈춰도 안다).
// 창 자체가 포커스를 잃으면 놓은 것을 못 받을 수 있어 끝난 것으로 본다(칸의 blur 는 아니다 — 캡처 단계로 듣지 않는다)
export function watchPointerHeld(target: Window): PointerHeld {
  let held = false
  const press = (): void => {
    held = true
  }
  const release = (): void => {
    held = false
  }
  const releases = ['pointerup', 'pointercancel'] as const
  target.addEventListener('pointerdown', press, true)
  for (const type of releases) target.addEventListener(type, release, true)
  target.addEventListener('blur', release)
  return {
    now: () => held,
    stop() {
      target.removeEventListener('pointerdown', press, true)
      for (const type of releases) target.removeEventListener(type, release, true)
      target.removeEventListener('blur', release)
    },
  }
}
