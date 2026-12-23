import type { ReactNode, Ref } from 'react'
import { CLUSTER_NAME } from '../display/clusterHead'
import type { NodeSettings } from '../sim/architecture'
import { nodeGroup } from './elementLines'
import type { PanelActions } from './panelActions'
import { PanelLines } from './PanelLines'
import { SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type ClusterPanelProps = {
  titleRef?: Ref<HTMLHeadingElement> // "클러스터 설정"으로 넘어오면 포커스를 받는다
  counts: ReactNode // "Deployment 2개 · 파드 12"
  nodes: NodeSettings
  actions: PanelActions
  folds: GroupFolds
}

// 클러스터를 골랐을 때의 설정 패널(SPEC-010): 제목, Deployment 와 파드의 수, 묶음 "노드 확장". 지우기·복제는 없다
export function ClusterPanel({ titleRef, counts, nodes, actions, folds }: ClusterPanelProps) {
  const head = (
    <div className="panel-head">
      <h2 ref={titleRef} className="panel-title" tabIndex={-1}>
        {CLUSTER_NAME}
      </h2>
      <span className="panel-kind">{counts}</span>
    </div>
  )
  return (
    <SettingsPanel head={head}>
      <PanelLines lines={[nodeGroup(nodes)]} commandOf={(changed) => ({ type: 'setNodes', nodes: changed })} actions={actions} folds={folds} />
    </SettingsPanel>
  )
}
