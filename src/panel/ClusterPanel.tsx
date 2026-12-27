import type { ReactNode, Ref } from 'react'
import { CLUSTER_NAME } from '../display/clusterHead'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_CLUSTER } from '../learn/entryOf'
import type { NodeSettings } from '../sim/architecture'
import { clusterLines } from './elementLines'
import { LearnGroup } from './LearnGroup'
import type { PanelActions } from './panelActions'
import { PanelLines } from './PanelLines'
import { SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type ClusterPanelProps = {
  titleRef?: Ref<HTMLHeadingElement> // "클러스터 설정"으로 넘어오면 포커스를 받는다
  counts: ReactNode // "Deployment 2개 · 파드 12"
  now: ReactNode // "지금" 구역: 묶음 "클러스터"
  nodes: NodeSettings
  actions: PanelActions
  folds: GroupFolds
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
}

// 클러스터를 골랐을 때의 카드(SPEC-010, SPEC-014 "카드"): 제목, Deployment 와 파드의 수, 묶음 "클러스터", 인스턴스 종류와 묶음 "노드 확장", "알아보기". 지우기·복제는 없다
export function ClusterPanel({ titleRef, counts, now, nodes, actions, folds, onLearn }: ClusterPanelProps) {
  const head = (
    <div className="panel-head">
      <h2 ref={titleRef} className="panel-title" tabIndex={-1}>
        {CLUSTER_NAME}
      </h2>
      <span className="panel-kind">{counts}</span>
    </div>
  )
  return (
    <SettingsPanel head={head} now={now} learn={<LearnGroup entryId={ENTRY_OF_CLUSTER} folds={folds} onLearn={onLearn} />}>
      <PanelLines lines={clusterLines(nodes)} commandOf={(changed) => ({ type: 'setNodes', nodes: changed })} actions={actions} folds={folds} onLearn={onLearn} />
    </SettingsPanel>
  )
}
