import { createContext, useContext, useSyncExternalStore } from 'react'
import type { ElementBlockProps } from '../element/ElementBlock'
import type { BlockStore } from './blockStore'

// 캔버스가 요소 모양에 블록 값 저장소를 건넨다(React Flow 의 nodes 에 값을 싣지 않으려고)
export const BlockContext = createContext<BlockStore | null>(null)

// 요소 하나의 블록 값. 그 값이 바뀔 때만 다시 그린다. 아키텍처에서 사라진 요소는 null(blockStore.ts)
export function useBlock(elementId: string): ElementBlockProps | null {
  const store = useContext(BlockContext)
  if (!store) throw new Error('요소 모양은 캔버스(BlockContext) 안에서만 그린다')
  return useSyncExternalStore(store.subscribe, () => store.get(elementId))
}
