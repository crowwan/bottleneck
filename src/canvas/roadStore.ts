// 연결마다 자기 길의 값(굵기와 넘침)만 받는 저장소. 블록 값(blockStore.ts)과 같은 방법이지만 걸음마다가 아니라
// 계산의 1초마다 다시 센다(그래프의 기록 · 비용과 같은 박자). 값이 그대로인 연결은 앞 객체를 줘 그 선을 다시 그리지 않는다
import { endsOf, roadOf, sameRoad, THIN_ROAD, type Road } from '../display/road'
import { isNewSecond } from '../graph/history'
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import type { SimResult } from '../sim/step'

export type RoadStore = {
  subscribe(listener: () => void): () => void
  get(connectionId: string): Road // 계산에 아직 없는 연결은 가는 선
}

export function createRoadStore(loop: SimLoop): RoadStore {
  let seen = loop.getResult()
  let roads = roadsOf(loop.getArchitecture(), seen, new Map())

  function refresh(): void {
    const result = loop.getResult()
    if (result === seen) return
    const previous = seen.time
    seen = result
    // 시각이 나아가지 않았으면 처음부터 다시 도는 것이고, 0초에서 떠난 첫 걸음은 1초를 기다리지 않고 바로 센다
    if (previous === 0 || result.time <= previous || isNewSecond(previous, result.time)) roads = roadsOf(loop.getArchitecture(), result, roads)
  }

  return {
    subscribe: loop.subscribe,
    get(connectionId) {
      refresh()
      return roads.get(connectionId) ?? THIN_ROAD
    },
  }
}

function roadsOf(architecture: Architecture, result: SimResult, previous: ReadonlyMap<string, Road>): Map<string, Road> {
  return new Map(
    architecture.connections.map((connection) => {
      const before = previous.get(connection.id)
      const road = roadOf(result.connections.get(connection.id), endsOf(connection, result))
      return [connection.id, before !== undefined && sameRoad(before, road) ? before : road]
    }),
  )
}
