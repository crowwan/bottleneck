import { useConnection, useReactFlowStoreApi } from '@xyflow/react'
import { useContext, useEffect, useLayoutEffect, useRef } from 'react'
import { ConnectReason } from '../element/ConnectReason'
import { lengthOf } from '../styles/lengthOf'
import { edgesOf, placeTipWithin, pointAnchor } from '../tip/placeTip'
import { ConnectContext } from './ConnectContext'
import { CoverContext, innerAreaOf } from './innerArea'
import { connectReasonText } from './problemText'
import './ConnectingOverlay.css'

// 잇는 중에 캔버스 위(React Flow 안, 확대 밖 화면 좌표)에 얹는 것: 이을 수 없는 블록 위에 있는 동안 포인터 옆의 이유 한 줄과,
// Esc 로 그만두기. Esc 는 다른 Esc(고른 것 풀기·뜬 정보 닫기)보다 먼저 받아 잇기만 그만둔다.
// 이유 한 줄의 자리는 올리면 뜨는 정보와 같은 규칙(placeTip): 포인터 오른쪽 아래(--tip-gap)에 뜨고, 보이는 곳의 끝(--tip-edge)을 넘는
// 축만 포인터 반대쪽으로 뒤집는다(#64). 캔버스 안의 것이라 조각 밑으로 들어가지 않게 안쪽 영역(SPEC-014) 안에서 놓는다
export function ConnectingOverlay({ onCancel }: { onCancel: () => void }) {
  const session = useContext(ConnectContext)
  // 포인터 아래 블록(React Flow 가 블록 전체를 덮는 받는 곳으로 찾는다)과 포인터 자리(캔버스 왼쪽 위 기준)
  const { toNodeId, pointer } = useConnection((connection) => ({
    toNodeId: connection.toNode?.id ?? null,
    pointer: connection.pointer,
  }))
  const store = useReactFlowStoreApi()
  const cover = useContext(CoverContext)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (session === null) return
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      store.optionsStore.getState().cancelConnection()
      onCancel()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [session, store, onCancel])

  const reason = session !== null && toNodeId !== null ? session.blockers.get(toNodeId) : undefined
  const text = reason === undefined ? null : connectReasonText(reason)

  // 그릴 때마다(포인터가 움직이거나 문장이 바뀌면) 크기를 재서 놓는다. 그리기 전에 놓아 끝에서 잘린 채 보이지 않게 한다
  useLayoutEffect(() => {
    const element = box.current
    const canvas = element?.closest('.canvas')
    if (!element || !canvas || pointer === null) return
    const style = getComputedStyle(element)
    const spacing = { gap: lengthOf(style, '--tip-gap'), edge: lengthOf(style, '--tip-edge') }
    const size = { width: element.offsetWidth, height: element.offsetHeight }
    const { left, top } = placeTipWithin(pointAnchor(pointer.x, pointer.y), size, edgesOf(innerAreaOf(canvas, cover)), spacing)
    element.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
  })

  if (text === null || pointer === null) return null
  return (
    <div ref={box} className="connecting-reason">
      <ConnectReason text={text} />
    </div>
  )
}
