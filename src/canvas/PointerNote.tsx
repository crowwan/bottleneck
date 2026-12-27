import { useContext, useLayoutEffect, useRef } from 'react'
import { ConnectReason } from '../element/ConnectReason'
import { lengthOf } from '../styles/lengthOf'
import { edgesOf, placeTipWithin, type TipAnchor } from '../tip/placeTip'
import { CoverContext, innerAreaOf } from './innerArea'
import './PointerNote.css'

// 끄는 동안 캔버스 위(React Flow 안, 확대 밖 화면 좌표)에 뜨는 한 줄. anchor 는 비켜 놓을 기준(캔버스 왼쪽 위에서 잰 px)이다.
// 자리는 올리면 뜨는 정보와 같은 규칙(placeTip): 기준의 오른쪽 아래(--tip-gap)에 뜨고, 보이는 곳의 끝(--tip-edge)을 넘는
// 축만 반대쪽으로 뒤집는다(#64). 캔버스 안의 것이라 조각 밑으로 들어가지 않게 안쪽 영역(SPEC-014) 안에서 놓는다
export function PointerNote({ text, anchor }: { text: string; anchor: TipAnchor }) {
  const cover = useContext(CoverContext)
  const box = useRef<HTMLDivElement>(null)

  // 그릴 때마다(포인터가 움직이거나 문장이 바뀌면) 크기를 재서 놓는다. 그리기 전에 놓아 끝에서 잘린 채 보이지 않게 한다
  useLayoutEffect(() => {
    const element = box.current
    const canvas = element?.closest('.canvas')
    if (!element || !canvas) return
    const style = getComputedStyle(element)
    const spacing = { gap: lengthOf(style, '--tip-gap'), edge: lengthOf(style, '--tip-edge') }
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    const { left, top } = placeTipWithin(anchor, size, edgesOf(innerAreaOf(canvas, cover)), spacing)
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  })

  return (
    <div ref={box} className="pointer-note">
      <ConnectReason text={text} />
    </div>
  )
}
