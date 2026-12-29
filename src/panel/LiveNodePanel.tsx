import { useState, type ReactNode } from 'react'
import { createClusterReader } from '../cluster/clusterView'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { EntryId } from '../learn/entries'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { NodePanel } from './NodePanel'
import type { GroupFolds } from './useGroupFolds'

type LiveNodePanelProps = {
  loop: SimLoop
  region: string // 어느 리전(id)의 클러스터인가
  number: number
  events?: ReactNode // 묶음 "Events"(LiveEventsGroup)
  folds: GroupFolds
  onPickCluster(): void
  onLearn(id: EntryId): void
}

// 도는 계산에 이은 노드의 카드. 노드가 사라지면 받는 쪽(App)이 클러스터를 고른다
export function LiveNodePanel({ loop, region, number, ...panel }: LiveNodePanelProps) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(null, clusterArchitecturesOf(loop, region), result))
  const node = data?.nodes.find((candidate) => candidate.number === number)
  return data && node ? <NodePanel node={node} regionCode={data.regionCode} instanceType={data.instanceType} {...panel} /> : null
}
