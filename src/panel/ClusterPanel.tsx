import type { ReactNode, Ref } from 'react'
import { clusterNameOf } from '../display/clusterHead'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_CLUSTER } from '../learn/entryOf'
import type { Region } from '../sim/architecture'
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
  events?: ReactNode // 묶음 "Events": 이 클러스터의 모든 줄(SPEC-023)
  region: Region // 이 클러스터가 있는 리전(SPEC-018)
  regionName: string | null // 리전이 둘 이상이면 제목에 드는 리전의 이름
  actions: PanelActions
  folds: GroupFolds
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
}

// 클러스터를 골랐을 때의 카드(SPEC-010, SPEC-014 "카드"): 제목, Deployment 와 파드의 수, 묶음 "클러스터", 인스턴스 종류와 묶음 "노드 확장", "Events", "알아보기". 지우기·복제는 없다
export function ClusterPanel({ titleRef, counts, now, events, region, regionName, actions, folds, onLearn }: ClusterPanelProps) {
  const head = (
    <div className="panel-head">
      <h2 ref={titleRef} className="panel-title" tabIndex={-1}>
        {clusterNameOf(regionName)}
      </h2>
      <span className="panel-kind">{counts}</span>
    </div>
  )
  return (
    <SettingsPanel head={head} now={now} events={events} learn={<LearnGroup entryId={ENTRY_OF_CLUSTER} folds={folds} onLearn={onLearn} />}>
      <PanelLines lines={clusterLines(region.id, region.cluster.nodes)} commandOf={(changed) => ({ type: 'setNodes', region: region.id, nodes: changed })} actions={actions} folds={folds} onLearn={onLearn} />
    </SettingsPanel>
  )
}
