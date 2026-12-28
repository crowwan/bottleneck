import { useState, type Ref } from 'react'
import { Cluster } from '../cluster/Cluster'
import { CLUSTER_GROUP_TITLE, clusterLineOf } from '../cluster/clusterText'
import { createClusterReader } from '../cluster/clusterView'
import { clusterArchitecturesOf } from '../display/shownCluster'
import { EnterButton } from '../inside/EnterButton'
import { clusterWords } from '../language/words/cluster'
import type { SimLoop } from '../loop/simLoop'
import { useSimValue } from '../loop/useSimLoop'
import type { ComputeElement } from '../sim/architecture'
import { FieldGroup } from './fields'
import type { GroupFolds } from './useGroupFolds'

type LiveClusterGroupProps = {
  loop: SimLoop
  region: string // 어느 리전(id)의 클러스터인가
  picked: ComputeElement | null // 고른 Deployment, null 이면 클러스터를 고른 것이다
  folds: GroupFolds
  onEnter?(): void // 클러스터 안으로 들어간다(SPEC-017). 없으면(이미 안이면) 단추가 없다
  enterRef?: Ref<HTMLButtonElement>
}

// 카드의 "지금" 끝에 오는 접는 묶음 "클러스터"(SPEC-014): 접히면 "파드 4 · 노드 3" 한 줄, 펴면 도는 계산을 그리는 클러스터 칸
export function LiveClusterGroup({ loop, region, picked, folds, onEnter, enterRef }: LiveClusterGroupProps) {
  const [read] = useState(createClusterReader)
  const data = useSimValue(loop, (result) => read(picked, clusterArchitecturesOf(loop, region), result))
  if (data === null) return null
  return (
    <FieldGroup
      title={clusterWords().clusterGroup}
      action={onEnter && <EnterButton ref={enterRef} onEnter={onEnter} />}
      fold={{ summary: clusterLineOf(data), open: folds.isOpen(CLUSTER_GROUP_TITLE), onToggle: () => folds.toggle(CLUSTER_GROUP_TITLE) }}
    >
      <Cluster data={data} inCard />
    </FieldGroup>
  )
}
