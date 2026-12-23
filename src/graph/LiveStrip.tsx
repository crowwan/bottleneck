import { useSyncExternalStore, type ReactNode } from 'react'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { Architecture, SimElement } from '../sim/architecture'
import { GraphStrip } from './GraphStrip'
import { stripHeadOf } from './graphView'
import type { GraphHistory } from './history'
import { LiveGraph } from './LiveGraph'

type LiveStripProps = {
  loop: SimLoop
  history: GraphHistory
  architecture: Architecture
  picked: SimElement | null // 선을 더 그릴 고른 요소(pickedElementOf)
  clusterPicked: boolean // 클러스터를 골랐는가. 그래프에 노드가 뜬 시각을 더한다
  open: boolean
  onToggle(): void
  roomy: boolean // 그래프가 이름표를 선 옆에 두고도 남을 만큼 긴 화면인가(wideScreen.ts). 아니면 클러스터 칸이 그래프 아래에 온다
  children: ReactNode // 클러스터 칸. 없으면 null
}

// 도는 계산에 이은 그래프 띠. 못 따라간 동안의 길이가 초마다 바뀌므로(SPEC-008) 기록을 여기서 읽어, 그때 화면 전체가 아니라 띠만 다시 그린다.
// 접혀 있어도 머리의 범례와 길이는 따라간다
export function LiveStrip({ loop, history, architecture, picked, clusterPicked, open, onToggle, roomy, children }: LiveStripProps) {
  // 범례가 가르는 처리 한도의 있고 없음(놓고 아직 돌지 않은 요소는 있는 것으로 본다)
  const hasLimit = useSimValue(loop, (result) => picked !== null && result.elements.get(picked.id)?.capacity !== null)
  useSyncExternalStore(history.subscribe, history.getRevision)
  const { legend, behindTime } = stripHeadOf(architecture, history, picked, hasLimit)

  return (
    <GraphStrip open={open} onToggle={onToggle} legend={legend} behindTime={behindTime} stacked={!roomy}>
      {/* 칸이 옆에 오면 그래프가 짧아진다(화면 폭 1024 에서 412px) */}
      <LiveGraph loop={loop} history={history} architecture={architecture} picked={picked} clusterPicked={clusterPicked} narrow={!roomy || children !== null} />
      {children}
    </GraphStrip>
  )
}
