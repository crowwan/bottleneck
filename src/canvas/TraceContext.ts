import { createContext, useContext, useSyncExternalStore } from 'react'
import { NO_TRACES, type GoneRoad, type RoadTrace } from '../display/trace'
import type { TraceReader } from './traceStore'

// 흔적이 뜨지 않는 캔버스(테스트)
export const NO_TRACE_STORE: TraceReader = { subscribe: () => () => {}, get: () => NO_TRACES }

// 캔버스가 연결 선과 블록에 바꾼 흔적(SPEC-015)을 건넨다. 흔적이 뜨고 사라질 때 달라진 것만 다시 그린다
export const TraceContext = createContext<TraceReader>(NO_TRACE_STORE)

export function useRoadTrace(connectionId: string): RoadTrace | undefined {
  const store = useContext(TraceContext)
  return useSyncExternalStore(store.subscribe, () => store.get().roads.get(connectionId))
}

export function useRoadTraces(): ReadonlyMap<string, RoadTrace> {
  const store = useContext(TraceContext)
  return useSyncExternalStore(store.subscribe, () => store.get().roads)
}

// 막대의 전의 값
export function useUsageTrace(elementId: string): number | undefined {
  const store = useContext(TraceContext)
  return useSyncExternalStore(store.subscribe, () => store.get().usages.get(elementId))
}

export function useGoneRoads(): readonly GoneRoad[] {
  const store = useContext(TraceContext)
  return useSyncExternalStore(store.subscribe, () => store.get().gone)
}
