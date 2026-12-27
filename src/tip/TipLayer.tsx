import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ConnectionTip } from '../element/ConnectionTip'
import { ElementTip } from '../element/ElementTip'
import { lengthOf } from '../styles/lengthOf'
import { placeTipClearOf, type TipAnchor, type TipSpacing } from './placeTip'
import type { TipController } from './tipController'
import type { TipStore } from './tipStore'
import './TipLayer.css'

type TipLayerProps = {
  tips: TipController
  store: TipStore
  id: string // 뜬 것의 id (블록의 aria-describedby 가 가리킨다)
  // 이 안에서 뜬다(화면 좌표): 화면, 넓은 화면에서는 조각과 카드에 가려지지 않는 안쪽 영역(SPEC-014)
  getBound(): TipAnchor
  // 조각에서 펼쳐 캔버스를 덮은 것(트래픽 판 · 비용 내역 · 이름 메뉴). 없으면 null. 뜬 것이 이것을 덮지 않게 비킨다
  getOpened(): TipAnchor | null
}

// 올리면 뜨는 정보를 그리는 층 (SPEC-002 "올리면 뜨는 정보"). body 에, 화면 좌표(position: fixed)로 그린다: 캔버스 안에 두면 위에 뜬 조각과 카드(SPEC-014)에 가려진다.
// React Flow 의 확대·축소 안에 넣지 않아 포인터 자리와 섞이지 않는다.
// - 다시 그리는 때: 떠 있는 요소가 바뀌거나(tips) 그 요소의 값이 바뀔 때(store)만. 다른 요소·캔버스는 다시 그리지 않는다
// - 포인터가 움직이면 React 를 거치지 않고 이 층의 transform 만 바꾼다
export function TipLayer({ tips, store, id, getBound, getOpened }: TipLayerProps) {
  const target = useSyncExternalStore(tips.subscribe, tips.getTarget)
  const content = useSyncExternalStore(store.subscribe, () => (target ? store.get(target.id) : null))
  const layer = useRef<HTMLDivElement>(null)

  // Esc 로 닫는다. 요소가 아닌 곳을 누르면 닫는다(요소를 누른 것은 그 요소의 처리기가 곧바로 다시 띄운다)
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') tips.dismiss()
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', tips.clear, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', tips.clear, true)
    }
  }, [tips])

  // 떠 있던 요소가 아키텍처에서 사라지면(지우기·되돌리기) 대상을 놓는다. 남겨 두면 그 요소가 되살아날 때
  // 포인터·포커스가 없는데도 옛 자리에 다시 뜬다(#64, 나타나는 동안 반투명해 옆 블록의 숫자와 겹쳐 보였다)
  useEffect(() => {
    if (target !== null && content === null) tips.clear()
  }, [target, content, tips])

  // 그릴 때마다(내용이 바뀌면 크기도 바뀐다) 그리고 자리가 바뀔 때마다 놓는다
  useLayoutEffect(() => {
    const element = layer.current
    if (!element) return
    const style = getComputedStyle(element)
    const spacing: TipSpacing = { gap: lengthOf(style, '--tip-gap'), edge: lengthOf(style, '--tip-edge') }
    function place(): void {
      const anchor = tips.getAnchor()
      if (!element || !anchor) return
      const size = { width: element.offsetWidth, height: element.offsetHeight }
      const { left, top } = placeTipClearOf(getOpened(), anchor, size, getBound(), spacing)
      element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    }
    place()
    return tips.subscribeAnchor(place)
  })

  if (!target || !content) return null
  return createPortal(
    <div ref={layer} className="tip-layer">
      {content.type === 'element' ? <ElementTip id={id} {...content} /> : <ConnectionTip id={id} {...content} />}
    </div>,
    document.body,
  )
}
