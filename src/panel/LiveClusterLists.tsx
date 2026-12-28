import { useState } from 'react'
import { nodeCountsText, nodeNameOf, NODES_GROUP_TITLE, nodeValueOf, podCountsText } from '../cluster/clusterText'
import { createClusterReader } from '../cluster/clusterView'
import { K8S_WORDS } from '../display/k8sWords'
import { clusterArchitecturesOf } from '../display/shownCluster'
import type { InsidePick } from '../inside/insidePick'
import { clusterWords } from '../language/words/cluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import { FieldGroup } from './fields'
import { PickList } from './PickList'
import type { GroupFolds } from './useGroupFolds'

type LiveClusterListsProps = {
  loop: SimLoop
  region: string // 어느 리전(id)의 클러스터인가
  folds: GroupFolds
  onPick(pick: InsidePick): void
}

// 클러스터 안에서 클러스터를 고른 카드의 "지금"(SPEC-017): Deployment 의 목록과, 접는 묶음 "노드"의 목록. 그림의 상자와 판을 누르는 것을 키보드로 한다.
// 바깥에서 이 자리에 있는 평면의 칸(LiveClusterGroup)은 그림과 같은 것이라 안에는 없다
export function LiveClusterLists({ loop, region, folds, onPick }: LiveClusterListsProps) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(null, clusterArchitecturesOf(loop, region), result))
  if (data === null) return null
  const { workloads, nodes } = data
  return (
    <>
      <PickList
        label={K8S_WORDS.deployment.word}
        rows={workloads.map((workload) => ({ key: workload.id, name: workload.name, value: podCountsText(workload) }))}
        onPick={(id) => onPick({ type: 'deployment', id })}
      />
      <FieldGroup title={clusterWords().nodesGroup} fold={{ summary: nodeCountsText(nodes), open: folds.isOpen(NODES_GROUP_TITLE), onToggle: () => folds.toggle(NODES_GROUP_TITLE) }}>
        <PickList
          label={clusterWords().nodesGroup}
          rows={nodes.map((node) => ({ key: node.number, name: nodeNameOf(node.number), value: nodeValueOf(node) }))}
          onPick={(number) => onPick({ type: 'node', number })}
        />
      </FieldGroup>
    </>
  )
}
