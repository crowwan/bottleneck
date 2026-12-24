import { useEffect, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent, type RefObject } from 'react'
import type { CanvasPlacement, DropPlace } from '../canvas/placement'
import type { Kind } from '../sim/architecture'
import { createPaletteDrag, type PaletteDrag } from './paletteDrag'

export type PaletteDrop = {
  drag: PaletteDrag // 끄는 동안의 요소가 포인터 자리를 구독한다(DragLayer)
  dragging: Kind | null // 지금 끄는 종류(문턱을 넘은 뒤)
  onPick(kind: Kind): void
  onDragStart(kind: Kind, event: ReactPointerEvent<HTMLButtonElement>): void
}

// 놓기 줄에서 놓기 (SPEC-003 "요소 놓기"): 누르기·Enter 는 캔버스에 보이는 곳의 가운데에(placeAtCenter), 끌어다 놓기는 놓은 자리에(placeAt) 놓거나 그 자리의 연결에 끼운다(SPEC-015).
// 끌기는 포인터 이벤트로 만든다(HTML 끌어다 놓기 API 는 터치에서 안 된다). 누른 단추가 포인터를 잡아(setPointerCapture)
// 끄는 동안 캔버스의 블록·바닥이 포인터 이벤트를 받지 않는다. 그래서 뗀 뒤의 click 은 늘 그 단추로 오고, 끌기 뒤의 그 click 은 삼킨다.
// 캔버스 밖에서 놓거나 Esc 면 아무것도 놓지 않는다
export function usePaletteDrop(
  canvas: RefObject<CanvasPlacement | null>,
  placeAtCenter: (kind: Kind) => void,
  placeAt: (kind: Kind, place: DropPlace) => void,
): PaletteDrop {
  const [drag] = useState(createPaletteDrag)
  const dragging = useSyncExternalStore(drag.subscribe, () => drag.getGhost()?.kind ?? null)
  // 지금 끌기의 창 이벤트 떼기. 끌기가 없으면 null
  const stopListening = useRef<(() => void) | null>(null)

  useEffect(() => () => stopListening.current?.(), [])

  function onPick(kind: Kind): void {
    if (drag.takeClick()) return
    placeAtCenter(kind)
  }

  function onDragStart(kind: Kind, event: ReactPointerEvent<HTMLButtonElement>): void {
    if (event.button !== 0) return
    stopListening.current?.()
    const { pointerId } = event
    event.currentTarget.setPointerCapture(pointerId)
    drag.press(kind, event.clientX, event.clientY)

    // 끌기가 끝남(놓음·그만둠·포인터를 잃음). 끌고 있었으면 올리면 뜨는 정보를 다시 띄울 수 있게
    function end(wasDragging: boolean): void {
      stop()
      if (wasDragging) canvas.current?.dragEnd()
    }
    function onMove(moved: PointerEvent): void {
      if (moved.pointerId !== pointerId) return
      const before = drag.getGhost()
      drag.move(moved.clientX, moved.clientY)
      if (drag.getGhost() === null) return
      if (before === null) canvas.current?.dragStart()
      drag.setInserting(canvas.current?.dragOver(kind, moved.clientX, moved.clientY) ?? false)
    }
    function onUp(up: PointerEvent): void {
      if (up.pointerId !== pointerId) return
      const dropped = drag.release()
      end(dropped !== null)
      const place = dropped && canvas.current?.dropPlace(dropped.kind, up.clientX, up.clientY)
      if (dropped && place) placeAt(dropped.kind, place)
    }
    function onLost(lost: PointerEvent): void {
      if (lost.pointerId !== pointerId) return
      const wasDragging = drag.getGhost() !== null
      drag.cancel()
      end(wasDragging)
    }
    // Esc 는 끌기만 그만둔다(고른 것을 풀거나 뜬 정보를 닫는 다른 Esc 처리기에 가지 않게 여기서 멈춘다)
    function onKey(key: KeyboardEvent): void {
      if (key.key !== 'Escape') return
      key.stopPropagation()
      const wasDragging = drag.getGhost() !== null
      drag.cancel()
      end(wasDragging)
    }
    function stop(): void {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onLost)
      window.removeEventListener('keydown', onKey, true)
      stopListening.current = null
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onLost)
    window.addEventListener('keydown', onKey, true)
    stopListening.current = stop
  }

  return { drag, dragging, onPick, onDragStart }
}
