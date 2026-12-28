import { useState, useSyncExternalStore } from 'react'
import { graphWords } from '../language/words/graph'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture, SimElement } from '../sim/architecture'
import { ElementGraph } from './ElementGraph'
import { behindTimeOf, createElementReader, elementNowOf, elementPointerOf } from './graphView'
import type { GraphHistory } from './history'

type LiveElementGraphProps = {
  loop: SimLoop
  history: GraphHistory
  architecture: Architecture
  picked: SimElement // 고른 요소(pickedElementOf)
}

// 도는 계산을 그리는 고른 요소의 그래프(카드의 "그래프" 구역). 선은 기록이 바뀔 때만, 지금 선은 걸음이 있는 프레임마다 다시 그린다
export function LiveElementGraph({ loop, history, architecture, picked }: LiveElementGraphProps) {
  const [read] = useState(() => createElementReader(history))
  const data = useSyncExternalStore(history.subscribe, () => read(architecture, picked))
  const time = useSimValue(loop, (result) => result.time)
  // 처리 한도의 있고 없음(놓고 아직 돌지 않은 요소는 있는 것으로 본다)
  const hasLimit = useSimValue(loop, (result) => result.elements.get(picked.id)?.capacity !== null)
  const [pointed, setPointed] = useState<number | null>(null)
  const pointer = pointed === null ? null : elementPointerOf(history, data.axis, pointed, picked)

  return (
    <ElementGraph
      label={labelOf(picked, hasLimit)}
      data={data}
      now={elementNowOf(time, data)}
      pointer={pointer}
      onPointer={setPointed}
      behindTime={behindTimeOf(architecture, history, picked, hasLimit)}
    />
  )
}

function labelOf({ kind }: SimElement, hasLimit: boolean): string {
  const words = graphWords()
  if (kind === 'queue') return words.waitingOverTime
  return hasLimit ? words.incomingAndCapacityOverTime : words.incomingOverTime
}
