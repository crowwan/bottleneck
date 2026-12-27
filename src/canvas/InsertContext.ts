import { createContext, useContext, useSyncExternalStore } from 'react'
import type { InsertStore, InsertTarget } from './insertStore'

// 캔버스가 연결 선과 안내에 끼워질 연결의 저장소를 건넨다
export const InsertContext = createContext<InsertStore | null>(null)

function useInsertStore(): InsertStore {
  const store = useContext(InsertContext)
  if (!store) throw new Error('끼워질 연결은 캔버스(InsertContext) 안에서만 읽는다')
  return store
}

// 이 연결에 끼워지는가. 답이 바뀔 때만 다시 그린다
export function useInsertable(connection: string): boolean {
  const store = useInsertStore()
  return useSyncExternalStore(store.subscribe, () => store.get()?.connection === connection)
}

// 끌고 있는 이 블록이 지금 놓으면 끼워지는가
export function useIsInserting(elementId: string): boolean {
  const store = useInsertStore()
  return useSyncExternalStore(store.subscribe, () => store.get()?.heldId === elementId)
}

export function useInsertTarget(): InsertTarget | null {
  const store = useInsertStore()
  return useSyncExternalStore(store.subscribe, store.get)
}
