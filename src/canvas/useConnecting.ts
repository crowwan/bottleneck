// 끌어 잇기(SPEC-003 "잇기")의 React Flow 처리기. 붙는 자리에서 끌기 시작하면 이을 수 없는 블록과 이유를 한 번 구하고(src/edit),
// 놓은 블록이 그 목록에 없으면 끈 블록 → 놓은 블록으로 잇는 처리기(EditActions.connect)를 부른다.
// 끄는 동안에는 올리면 뜨는 정보가 뜨지 않는다. Esc(cancel)로 그만두면 그 뒤에 오는 놓기는 잇지 않는다
import type { Connection, IsValidConnection, OnConnect, OnConnectEnd, OnConnectStart } from '@xyflow/react'
import { useMemo, useRef, useState } from 'react'
import { connectBlockers } from '../edit/commands'
import type { Architecture } from '../sim/architecture'
import type { TipController } from '../tip/tipController'
import type { ConnectSession } from './ConnectContext'
import type { EditActions } from './EditContext'
import type { ConnectionEdge } from './toFlow'

export type ConnectHandlers = {
  onConnectStart: OnConnectStart
  onConnectEnd: OnConnectEnd
  onConnect: OnConnect
  isValidConnection: IsValidConnection<ConnectionEdge>
}

export type Connecting = {
  session: ConnectSession | null // 잇는 중이면 끈 블록과 이을 수 없는 블록들
  handlers: ConnectHandlers | null // 고칠 수 없는 캔버스(좁은 화면)는 null
  cancel(): void // Esc: 그만두기
}

export function useConnecting(architecture: Architecture, actions: EditActions | null, tips: TipController): Connecting {
  const [session, setSession] = useState<ConnectSession | null>(null)
  // React Flow 는 끌기 시작과 같은 포인터 이벤트 안에서 isValidConnection 을 부른다. 다시 그리기를 기다리지 않게 같은 값을 여기에도 둔다
  const current = useRef<ConnectSession | null>(null)

  const connecting = useMemo(() => {
    function end(): void {
      current.current = null
      setSession(null)
      tips.dragEnd()
    }
    const handlers: ConnectHandlers | null =
      actions === null
        ? null
        : {
            onConnectStart(_event, { nodeId }) {
              if (nodeId === null) return
              const started = { from: nodeId, blockers: connectBlockers(architecture, nodeId) }
              current.current = started
              setSession(started)
              tips.dragStart()
            },
            onConnectEnd: end,
            onConnect(connection) {
              if (canConnect(current.current, connection)) actions.connect(connection.source, connection.target)
            },
            isValidConnection(connection) {
              return canConnect(current.current, connection)
            },
          }
    return { handlers, cancel: end }
  }, [architecture, actions, tips])

  return { session, ...connecting }
}

// 끈 블록에서 시작했고 놓은 블록이 이을 수 없는 목록에 없다. 그만둔 뒤(session 없음)는 잇지 않는다
function canConnect(session: ConnectSession | null, connection: Connection | ConnectionEdge): boolean {
  return session !== null && connection.source === session.from && !session.blockers.has(connection.target)
}
