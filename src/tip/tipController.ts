// 올리면 뜨는 정보의 대상과 자리 (SPEC-002 "올리면 뜨는 정보", AC-20·24). React 를 모르는 작은 저장소다.
// - 대상(요소 id 와 무엇으로 떴는지)이 바뀔 때만 subscribe 쪽에 알린다. 떠 있는 층만 이것으로 다시 그린다
// - 같은 요소 위에서 포인터가 움직이면 자리만 바뀌어 subscribeAnchor 쪽에 알린다. 층은 React 를 거치지 않고 자리만 옮긴다
// - 하나만 뜬다. 포인터·터치·포커스 가운데 마지막 것이 대상이다
import { pointAnchor, sideAnchor, type TipAnchor } from './placeTip'

// pointer: 마우스를 올림(포인터를 따라간다), touch: 눌러서 뜸(다른 곳을 누를 때까지), focus: 키보드 포커스(블록 옆)
export type TipVia = 'pointer' | 'touch' | 'focus'
export type TipTarget = { readonly id: string; readonly via: TipVia }

export type TipController = {
  subscribe(listener: () => void): () => void
  getTarget(): TipTarget | null
  subscribeAnchor(listener: () => void): () => void
  getAnchor(): TipAnchor | null
  // 마우스가 요소 위에 들어오거나 움직임
  pointerAt(id: string, x: number, y: number): void
  // 요소를 누름. 터치는 손가락을 떼도 남는다. Esc 로 닫은 요소도 누르면 다시 뜬다
  press(id: string, x: number, y: number, kind: 'mouse' | 'touch'): void
  // 마우스가 요소를 벗어남
  pointerLeave(id: string): void
  // 요소 블록에 포커스가 감(block: 블록의 화면 자리)
  focus(id: string, block: TipAnchor): void
  blur(id: string): void
  // Esc: 닫고, 그 요소에 머무는 동안(포커스가 나가거나 포인터가 벗어날 때까지) 다시 띄우지 않는다
  dismiss(): void
  // 요소가 아닌 곳을 누름
  clear(): void
  // 캔버스가 밀리거나 확대됨: 블록이 옮겨 가 기준을 잃으므로 닫는다. 포인터로 뜬 것도 닫는다
  // (포인터를 움직이지 않고 휠로 확대하면 포인터 밑의 요소가 바뀐다). 다음 포인터 움직임에 그 자리의 요소가 다시 뜬다
  viewportMoved(): void
  // 블록을 끄는 동안(SPEC-003 옮기기): 떠 있던 것을 닫고, 놓을 때까지 무엇으로도 띄우지 않는다
  dragStart(): void
  dragEnd(): void
  // 앱이 포커스를 넘길 때(키로 놓거나 복제한 새 요소, SPEC-009): 떠 있던 것을 닫고, handOver 가 옮긴 포커스로는 띄우지 않는다.
  // 뒤에 포커스가 나갔다 오거나 포인터를 움직이면 다시 뜬다
  quietly(handOver: () => void): void
  // 캔버스 위의 포인터가 여기 있다(블록 밖이어도). 가만히 둔 포인터를 가리는 데 쓴다: 화면이 바뀌면 브라우저는 움직이지 않은
  // 포인터로도 올림을 보내, 이것이 없으면 quietly 바로 뒤에 다시 뜬다
  pointerSeen(x: number, y: number): void
}

export function createTipController(): TipController {
  let target: TipTarget | null = null
  let anchor: TipAnchor | null = null
  let dismissed: string | null = null
  let dragging = false
  let quiet = false
  let pointer: { readonly x: number; readonly y: number } | null = null
  let resting = false // quietly 뒤로 포인터가 움직이지 않았는가
  const listeners = new Set<() => void>()
  const anchorListeners = new Set<() => void>()

  function show(id: string, via: TipVia, at: TipAnchor): void {
    if (dragging || quiet) return
    anchor = at
    if (target?.id !== id || target.via !== via) {
      target = { id, via }
      for (const listener of listeners) listener()
    }
    for (const listener of anchorListeners) listener()
  }

  function hide(): void {
    if (target === null) return
    target = null
    for (const listener of listeners) listener()
  }

  // 그 요소에 머무는 것이 끝나면 Esc 로 닫은 것을 푼다
  function leftElement(id: string): void {
    if (dismissed === id) dismissed = null
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getTarget: () => target,
    subscribeAnchor(listener) {
      anchorListeners.add(listener)
      return () => anchorListeners.delete(listener)
    },
    getAnchor: () => anchor,
    pointerAt(id, x, y) {
      if (dismissed === id || resting) return
      show(id, 'pointer', pointAnchor(x, y))
    },
    press(id, x, y, kind) {
      dismissed = null
      resting = false
      show(id, kind === 'touch' ? 'touch' : 'pointer', pointAnchor(x, y))
    },
    pointerLeave(id) {
      leftElement(id)
      if (target?.id === id && target.via === 'pointer') hide()
    },
    focus(id, block) {
      dismissed = null
      // 누른 요소는 포커스도 받는다. 이미 포인터·터치로 떠 있으면 그 자리에 둔다
      if (target?.id === id) return
      show(id, 'focus', sideAnchor(block))
    },
    blur(id) {
      leftElement(id)
      if (target?.id === id && target.via === 'focus') hide()
    },
    dismiss() {
      if (target === null) return
      dismissed = target.id
      hide()
    },
    clear: hide,
    viewportMoved: hide,
    dragStart() {
      dragging = true
      hide()
    },
    dragEnd() {
      dragging = false
    },
    quietly(handOver) {
      hide()
      quiet = true
      handOver()
      quiet = false
      resting = pointer !== null
    },
    pointerSeen(x, y) {
      if (pointer?.x === x && pointer.y === y) return
      pointer = { x, y }
      resting = false
    },
  }
}
