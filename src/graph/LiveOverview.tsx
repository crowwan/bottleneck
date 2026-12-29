import { useMemo, useState, useSyncExternalStore } from 'react'
import { inLanguage } from '../language/language'
import { useLanguage } from '../language/useLanguage'
import { graphWords } from '../language/words/graph'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture } from '../sim/architecture'
import type { OverviewData } from './graphData'
import { overviewNowOf, overviewPointerOf } from './graphView'
import type { GraphHistory } from './history'
import { LiveEventMarks, type EventMarksSource } from './LiveEventMarks'
import { OverviewGraph } from './OverviewGraph'

type LiveOverviewProps = {
  loop: SimLoop
  history: GraphHistory
  read(architecture: Architecture): OverviewData // createOverviewReader. 작은 그래프와 같은 것을 쓴다
  architecture: Architecture // 고친 것까지의 지금 아키텍처(멈춘 동안 바꿔도 올 모양이 바로 바뀐다)
  eventMarks?: EventMarksSource // 시각 축에 설 Events 의 표식(SPEC-023). 그래프 판만 준다
  inStrip?: boolean // 좁은 화면의 그래프 띠인가. 범례가 있어 이름표에 선의 이름을 붙이지 않는다
}

// 도는 계산을 그리는 시험 전체의 그래프(그래프 판, 좁은 화면의 띠). 선은 기록·올 모양이 바뀔 때만, 지금 선과 이름표는 걸음이 있는 프레임마다 다시 그린다.
// 접힌 동안에는 이 부품이 없어 아무것도 하지 않는다(기록은 history 가 계속 쌓는다)
export function LiveOverview({ loop, history, read, architecture, eventMarks, inStrip = false }: LiveOverviewProps) {
  const data = useSyncExternalStore(history.subscribe, () => read(architecture))
  const result = useSimValue(loop, (latest) => latest)
  const named = !inStrip
  const language = useLanguage()
  const now = useMemo(() => inLanguage(language, () => overviewNowOf(architecture, result, data.axis, { named })), [language, architecture, result, data, named])
  // 포인터가 올라 있는 자리. 시각이 아니라 자리를 갖고 있어, 가만히 두면 축이 밀리거나 그 시각이 지나는 대로 값이 따라간다
  const [pointed, setPointed] = useState<number | null>(null)
  const pointer = pointed === null ? null : overviewPointerOf(architecture, history, data.axis, pointed, { named })

  return (
    <OverviewGraph
      label={graphWords().overview}
      data={data}
      now={now}
      pointer={pointer}
      onPointer={setPointed}
      eventRows={eventMarks?.regions.length}
      eventMarks={eventMarks && <LiveEventMarks {...eventMarks} axis={data.axis} onPointer={setPointed} />}
    />
  )
}
