import { useMemo, useState, useSyncExternalStore } from 'react'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture, SimElement } from '../sim/architecture'
import { Graph } from './Graph'
import { createGraphReader, nowMarkerOf, pointerMarkerOf } from './graphView'
import type { GraphHistory } from './history'

type LiveGraphProps = {
  loop: SimLoop
  history: GraphHistory
  architecture: Architecture // 고친 것까지의 지금 아키텍처(멈춘 동안 바꿔도 올 모양이 바로 바뀐다)
  picked: SimElement | null // 선을 더 그릴 고른 요소(pickedElementOf)
  clusterPicked: boolean // 클러스터를 골랐는가. 노드가 뜬 시각을 더한다
  narrow: boolean // 그래프가 짧은가(Graph)
}

// 도는 계산을 그리는 그래프. 선은 기록·올 모양·고른 요소가 바뀔 때만, 지금 선과 이름표는 걸음이 있는 프레임마다 다시 그린다.
// 접힌 동안에는 이 부품이 없어 아무것도 하지 않는다(기록은 history 가 계속 쌓는다)
export function LiveGraph({ loop, history, architecture, picked, clusterPicked, narrow }: LiveGraphProps) {
  const [read] = useState(() => createGraphReader(history))
  const data = useSyncExternalStore(history.subscribe, () => read(architecture, picked, clusterPicked))
  const result = useSimValue(loop, (latest) => latest)
  const now = useMemo(() => nowMarkerOf(architecture, result, data.axis, picked), [architecture, result, data, picked])
  // 포인터가 올라 있는 자리. 시각이 아니라 자리를 갖고 있어, 가만히 두면 축이 밀리거나 그 시각이 지나는 대로 값이 따라간다
  const [pointed, setPointed] = useState<number | null>(null)
  const pointer = pointed === null ? null : pointerMarkerOf(architecture, history, data.axis, pointed, picked)

  return <Graph label="시간에 따른 트래픽과 응답 시간" data={data} now={now} pointer={pointer} narrow={narrow} onPointer={setPointed} />
}
