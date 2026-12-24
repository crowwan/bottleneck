// 연결마다 자기 길의 값(굵기와 넘침)만 받는 저장소. 블록 값(blockStore.ts)과 같은 방법이지만 걸음마다가 아니라
// 계산의 1초마다 다시 센다(그래프의 기록 · 비용과 같은 박자). 값이 그대로인 연결은 앞 객체를 줘 그 선을 다시 그리지 않는다
import { roadsOf, sameRoad, THIN_ROAD, type Road } from '../display/road'
import { isNewSecond } from '../graph/history'
import type { SimLoop } from '../loop/simLoop'

export type RoadStore = {
  subscribe(listener: () => void): () => void
  get(connectionId: string): Road // 계산에 아직 없는 연결은 가는 선
}

export function createRoadStore(loop: SimLoop): RoadStore {
  let seen = loop.getResult()
  let roads = roadsOf(loop.getArchitecture(), seen)

  function refresh(): void {
    const result = loop.getResult()
    if (result === seen) return
    const previous = seen.time
    seen = result
    const architecture = loop.getArchitecture()
    // 막 이은 연결(끼워 넣기 · 되돌리기)도 첫 걸음에 바로 센다: 흐르는데 가는 선으로 남으면 흔적(6초)과 견줄 길이 없다
    const joined = architecture.connections.some(({ id }) => !roads.has(id))
    // 시각이 나아가지 않았으면 처음부터 다시 도는 것이고, 0초에서 떠난 첫 걸음은 1초를 기다리지 않고 바로 센다
    if (joined || previous === 0 || result.time <= previous || isNewSecond(previous, result.time)) roads = keepSame(roads, roadsOf(architecture, result))
  }

  return {
    subscribe: loop.subscribe,
    get(connectionId) {
      refresh()
      return roads.get(connectionId) ?? THIN_ROAD
    },
  }
}

// 값이 그대로인 길은 앞 객체를 쓴다
function keepSame(previous: ReadonlyMap<string, Road>, next: ReadonlyMap<string, Road>): Map<string, Road> {
  return new Map(
    [...next].map(([id, road]) => {
      const before = previous.get(id)
      return [id, before !== undefined && sameRoad(before, road) ? before : road]
    }),
  )
}
