// 끌어 잇는 중(SPEC-003 "잇기")의 상태를 요소 모양(ElementNode)과 이유 층(ConnectingOverlay)에 건넨다. 잇는 중이 아니면 null
import { createContext } from 'react'
import type { RejectReason } from '../edit/commands'

export type ConnectSession = {
  readonly from: string // 끈 블록
  readonly blockers: ReadonlyMap<string, RejectReason> // 이을 수 없는 블록과 그 이유(자기 자신 포함, src/edit 의 connectBlockers)
}

export const ConnectContext = createContext<ConnectSession | null>(null)
