import { useSyncExternalStore } from 'react'
import type { Architecture } from '../sim/architecture'
import type { OverviewData } from './graphData'
import type { GraphHistory } from './history'
import { MiniGraph } from './MiniGraph'

type LiveMiniGraphProps = {
  history: GraphHistory
  read(architecture: Architecture): OverviewData // 그래프 판과 같은 것(LiveOverview)
  architecture: Architecture
  open: boolean
  onToggle(): void
  sheetId: string
}

// 도는 계산에 이은 작은 그래프
export function LiveMiniGraph({ history, read, architecture, ...button }: LiveMiniGraphProps) {
  const data = useSyncExternalStore(history.subscribe, () => read(architecture))
  return <MiniGraph data={data} {...button} />
}
