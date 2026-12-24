import { createContext, useContext, useSyncExternalStore } from 'react'
import type { Road } from '../display/road'
import type { RoadStore } from './roadStore'

// 캔버스가 연결 선에 길의 저장소를 건넨다(React Flow 의 edges 에 값을 싣지 않으려고)
export const RoadContext = createContext<RoadStore | null>(null)

// 연결 하나의 길. 굵기가 바뀔 때만 다시 그린다
export function useRoad(connectionId: string): Road {
  const store = useContext(RoadContext)
  if (!store) throw new Error('연결 선은 캔버스(RoadContext) 안에서만 그린다')
  return useSyncExternalStore(store.subscribe, () => store.get(connectionId))
}
