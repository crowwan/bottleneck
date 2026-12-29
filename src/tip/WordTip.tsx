import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { lengthOf } from '../styles/lengthOf'
import { placeTip, sideAnchor } from './placeTip'
import { wordTips } from './useWordTip'
import './TipLayer.css'

type WordTipProps = {
  id: string
  hint: ReactNode // 한 줄. Events 의 줄만 여럿이다(메시지와 풀이)
  anchor: RefObject<Element | null> // 포커스로 떴을 때 옆에 놓일 것
}

// 말에 올리거나 포커스가 가면 뜨는 설명 한 줄(SPEC-010 AC-33). 떠 있는 동안에만 그린다. 층의 모양과 자리 규칙은 요소의 정보(TipLayer)와 같다.
// body 에 그려 클러스터 칸(그림 하나)과 패널의 글자 모양을 물려받지 않는다
export function WordTip({ id, hint, anchor }: WordTipProps) {
  const layer = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = layer.current
    if (!element) return
    const style = getComputedStyle(element)
    const spacing = { gap: lengthOf(style, '--tip-gap'), edge: lengthOf(style, '--tip-edge') }
    function place(): void {
      const beside = wordTips.getTarget()?.via === 'focus' && anchor.current
      const at = beside ? sideAnchor(beside.getBoundingClientRect()) : wordTips.getAnchor()
      if (!element || !at) return
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      const { left, top } = placeTip(at, size, { width: window.innerWidth, height: window.innerHeight }, spacing)
      element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    }
    // 패널이 스크롤되면 포커스로 뜬 것은 칸을 따라가고(Tab 이 칸을 보이게 스크롤한다), 포인터로 뜬 것은 기준을 잃어 닫는다
    function onScroll(): void {
      if (wordTips.getTarget()?.via === 'focus') place()
      else wordTips.clear()
    }
    place()
    const stop = wordTips.subscribeAnchor(place)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      stop()
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [anchor, hint])

  // 칸의 Esc 는 문서까지 올라오지 않아(FieldInput) 내려가는 길에 듣는다
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') wordTips.dismiss()
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('pointerdown', wordTips.clear, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('pointerdown', wordTips.clear, true)
    }
  }, [])

  return createPortal(
    <div ref={layer} id={id} role="tooltip" className="tip-layer tip-line word-tip">
      {hint}
    </div>,
    document.body,
  )
}
