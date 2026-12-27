// 끄는 것을 지금 놓으면 끼워질 연결(SPEC-015 "끼워 넣기"). 포인터가 움직일 때마다 바뀌므로 앱이나 캔버스를 다시 그리지 않게 저장소로 두고,
// 파랗게 되는 선(ConnectionEdge)과 안내 한 줄(InsertHint)만 읽는다
import type { TipAnchor } from '../tip/placeTip'

export type InsertTarget = {
  readonly connection: string // 연결의 id
  readonly heldId: string | null // 끌고 있는 캔버스의 블록. 놓기 줄에서 끄는 중이면 null
  readonly hint: string // 안내 한 줄
  readonly held: TipAnchor // 끌고 있는 블록의 자리(캔버스 왼쪽 위에서 잰 px). 안내가 비켜 뜬다
}

export type InsertStore = {
  subscribe(listener: () => void): () => void
  get(): InsertTarget | null
  set(target: InsertTarget | null): void
}

export function createInsertStore(): InsertStore {
  let target: InsertTarget | null = null
  const listeners = new Set<() => void>()
  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => target,
    set(next) {
      if (next === target) return
      target = next
      for (const listener of listeners) listener()
    },
  }
}
