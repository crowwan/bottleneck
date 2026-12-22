import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

// 뜬 창을 여닫는 길(SPEC-007 "새로운 기능 창"). 받는 쪽은 열린 동안만 창을 그리고, 그려지면 여기서 showModal() 로 연다
// (뒤 막기·Tab 가두기·Esc 는 브라우저가 한다). 닫는 길(×·바깥·Esc)은 모두 브라우저의 close 이벤트로 모여 onClose 를 한 번 부른다.
// × 는 받는 쪽이 돌려받은 ref 의 close() 로 닫는다
export function useModalDialog(onClose: () => void): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null)

  // StrictMode 가 두 번 불러도 한 번만 연다
  useLayoutEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal()
  }, [])

  // 바깥(뒤 가림)을 누르면 이벤트의 대상이 dialog 자신이다(TitledDialog). 바깥에서 눌러 바깥에서 뗀 것만 닫는다:
  // 안에서 글자를 골라 끌다가 바깥에서 떼어도 click 의 대상은 dialog 라 누른 곳까지 본다
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    let pressedOutside = false
    function onPointerDown(event: PointerEvent): void {
      pressedOutside = event.target === event.currentTarget
    }
    function onClick(event: MouseEvent): void {
      if (pressedOutside && event.target === event.currentTarget) ref.current?.close()
    }
    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('click', onClick)
    dialog.addEventListener('close', onClose)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('click', onClick)
      dialog.removeEventListener('close', onClose)
    }
  }, [onClose])

  return ref
}
