import { useEffect, useLayoutEffect, useRef } from 'react'
import { lengthOf } from '../styles/lengthOf'
import { placeTip, pointAnchor } from '../tip/placeTip'
import '../tip/TipLayer.css'

// 파드 칸에 올리면 뜨는 작은 정보(SPEC-010 "클러스터 칸"). 요소의 정보(TipLayer)와 같은 층의 모양과 자리 규칙이고, 글자는 한 줄이다.
// 다른 곳을 누르면 닫는다(터치로 띄운 것은 손가락을 떼도 남는다)
export function PodTip({ text, x, y, onClose }: { text: string; x: number; y: number; onClose: () => void }) {
  const layer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    document.addEventListener('pointerdown', onClose, true)
    return () => document.removeEventListener('pointerdown', onClose, true)
  }, [onClose])

  useLayoutEffect(() => {
    const element = layer.current
    if (!element) return
    const style = getComputedStyle(element)
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    const spacing = { gap: lengthOf(style, '--tip-gap'), edge: lengthOf(style, '--tip-edge') }
    const { left, top } = placeTip(pointAnchor(x, y), size, { width: window.innerWidth, height: window.innerHeight }, spacing)
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  }, [text, x, y])

  return (
    <div ref={layer} role="tooltip" className="tip-layer tip-line">
      {text}
    </div>
  )
}
