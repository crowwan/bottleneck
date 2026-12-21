import { useConnection, useReactFlowStoreApi } from '@xyflow/react'
import { useContext, useEffect } from 'react'
import { ConnectReason } from '../element/ConnectReason'
import { ConnectContext } from './ConnectContext'
import { connectReasonText } from './problemText'
import './ConnectingOverlay.css'

// 잇는 중에 캔버스 위(React Flow 안, 확대 밖 화면 좌표)에 얹는 것: 이을 수 없는 블록 위에 있는 동안 포인터 옆의 이유 한 줄과,
// Esc 로 그만두기. Esc 는 다른 Esc(고른 것 풀기·뜬 정보 닫기)보다 먼저 받아 잇기만 그만둔다
export function ConnectingOverlay({ onCancel }: { onCancel: () => void }) {
  const session = useContext(ConnectContext)
  // 포인터 아래 블록(React Flow 가 블록 전체를 덮는 받는 곳으로 찾는다)과 포인터 자리(캔버스 왼쪽 위 기준)
  const { toNodeId, pointer } = useConnection((connection) => ({
    toNodeId: connection.toNode?.id ?? null,
    pointer: connection.pointer,
  }))
  const store = useReactFlowStoreApi()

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
  if (text === null || pointer === null) return null
  return (
    <div className="connecting-reason" style={{ transform: `translate(${pointer.x}px, ${pointer.y}px)` }}>
      <ConnectReason text={text} />
    </div>
  )
}
