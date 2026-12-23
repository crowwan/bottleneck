// 화면이 지금 보일 비용 (SPEC-013 "위 줄의 값"). 고리를 구독해 값을 다시 세는 때를 정하는 작은 저장소. React 를 모른다.
// 다시 세는 때는 셋이다: 계산의 시각이 1초를 넘을 때(그래프의 기록과 같은 박자), 처음부터 다시 돌 때, 비용이 달라질 수 있게 고쳤을 때.
// 그 사이에는 같은 객체라 프레임마다 다시 그리지 않는다. 위 줄의 단추와 내역이 같은 값을 읽는다
import { isNewSecond } from '../graph/history'
import type { SimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import { costOf, type Cost } from '../sim/cost'
import type { SimResult } from '../sim/step'

export type CostStore = {
  subscribe(listener: () => void): () => void
  get(): Cost // 알릴 때까지 같은 객체
  // 고친 아키텍처를 바로 알린다(고리에 넘긴 뒤에 부른다). 고리는 걸음이 있어야 알리므로, 멈춘 동안 고친 것은 이 길로만 안다
  setArchitecture(architecture: Architecture): void
}

// 고리와 함께 만들고 함께 버린다(구독을 풀지 않는다)
export function createCostStore(loop: SimLoop): CostStore {
  let counted = loop.getArchitecture() // 지금 비용을 센 아키텍처
  let last = loop.getResult().time // 앞 알림의 시각
  let cost = costOf(counted, resultFor(counted, loop))
  const listeners = new Set<() => void>()

  function count(): void {
    counted = loop.getArchitecture()
    cost = costOf(counted, resultFor(counted, loop))
    for (const listener of listeners) listener()
  }

  loop.subscribe(() => {
    const { time } = loop.getResult()
    const previous = last
    last = time
    // 시각이 나아가지 않은 알림은 처음부터 다시 돈 것이다(0초에 멈춘 채 고치고 처음부터를 누른 것도). 시험이 끝났다는 알림에도 다시 세지만 값은 같다
    if (time <= previous || isNewSecond(previous, time)) count()
  })

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    get: () => cost,
    setArchitecture(next) {
      if (!runsSame(counted, next)) count()
    },
  }
}

// 이 아키텍처의 값을 셀 결과. 지금 결과에 고친 것이 들어 있지 않으면 한 걸음 간 결과다.
// 멈춘 채 지웠다 되돌린 요소는 아키텍처가 앞의 것이어도 결과에 없다(고리가 지울 때 뺐다)
function resultFor(architecture: Architecture, loop: SimLoop): SimResult {
  const result = loop.getResult()
  const isCurrent = runsSame(architecture, loop.getSteppedArchitecture()) && architecture.elements.every(({ id }) => result.elements.has(id))
  return isCurrent ? result : loop.getNextResult()
}

// 계산이 같은가: 자리와 이름만 다르면 같다(블록을 끄는 동안 값이 움직이지 않게).
// 고치는 명령이 바꾸지 않은 것은 같은 객체로 남기므로 객체가 같은지만 본다. 시험 길이는 바뀌면 고리가 처음부터 돌아 따로 안다
function runsSame(a: Architecture, b: Architecture): boolean {
  if (a === b) return true
  return (
    a.connections === b.connections &&
    a.cluster === b.cluster &&
    a.elements.length === b.elements.length &&
    a.elements.every(({ id, product, settings }, index) => {
      const other = b.elements[index]
      return id === other.id && product === other.product && settings === other.settings
    })
  )
}
