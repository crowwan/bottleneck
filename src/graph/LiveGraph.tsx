import { useMemo, useState, useSyncExternalStore } from 'react'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture } from '../sim/architecture'
import { Graph } from './Graph'
import { createGraphReader, nowMarkerOf } from './graphView'
import type { GraphHistory } from './history'

type LiveGraphProps = {
  loop: SimLoop
  history: GraphHistory
  architecture: Architecture // 고친 것까지의 지금 아키텍처(멈춘 동안 바꿔도 올 모양이 바로 바뀐다)
  narrow: boolean
}

// 도는 계산을 그리는 그래프. 선은 기록이나 올 모양이 바뀔 때만, 지금 선과 이름표는 걸음이 있는 프레임마다 다시 그린다.
// 접힌 동안에는 이 부품이 없어 아무것도 하지 않는다(기록은 history 가 계속 쌓는다)
export function LiveGraph({ loop, history, architecture, narrow }: LiveGraphProps) {
  const [read] = useState(() => createGraphReader(history))
  const data = useSyncExternalStore(history.subscribe, () => read(architecture))
  const result = useSimValue(loop, (latest) => latest)
  const now = useMemo(() => nowMarkerOf(architecture, result, data.axis), [architecture, result, data])

  return <Graph label="시간에 따른 트래픽과 응답 시간" data={data} now={now} narrow={narrow} />
}
