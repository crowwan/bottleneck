import type { ClusterNode } from '../cluster/clusterData'
import { nodeNameOf, nodePlaceText, podsPerDeployment, usageAmountOf } from '../cluster/clusterText'
import { RESOURCE_LABELS } from '../display/resourceText'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_NODE } from '../learn/entryOf'
import type { InstanceType, RegionCode } from '../sim/architecture'
import { CLUSTER_SETTINGS_LABEL } from './elementLines'
import { LearnGroup } from './LearnGroup'
import { SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type NodePanelProps = {
  node: ClusterNode
  regionCode: RegionCode
  instanceType: InstanceType
  folds: GroupFolds
  onPickCluster(): void // 클러스터를 고른다. 노드의 설정(인스턴스 종류 · 노드 확장)이 거기 있다
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
}

// 노드를 골랐을 때의 카드(SPEC-017). 클러스터 안에서만 고른다. 노드 하나를 고치는 것은 없어 값만 있고, 키보드로 돌아갈 길로 "클러스터 설정"이 있다
export function NodePanel({ node, regionCode, instanceType, folds, onPickCluster, onLearn }: NodePanelProps) {
  const { number, usage, pods } = node
  const placed = podsPerDeployment(pods)
  const rows = [
    { key: 'instanceType', term: '인스턴스 종류', value: instanceType },
    ...(['cpu', 'memory'] as const).map((resource) => ({ key: resource, term: RESOURCE_LABELS[resource], value: usageAmountOf(resource, usage) })),
    ...placed.map(({ id, name, count }) => ({ key: `deployment-${id}`, term: name, value: `파드 ${count}` })),
    ...(placed.length === 0 ? [{ key: 'none', term: '파드', value: '없음' }] : []),
  ]
  const head = (
    <div className="panel-head">
      <h2 className="panel-title" tabIndex={-1}>
        {nodeNameOf(number)}
      </h2>
      <span className="panel-kind">{nodePlaceText(node, regionCode)}</span>
    </div>
  )
  const now = (
    <dl className="panel-now">
      {rows.map(({ key, term, value }) => (
        <div key={key}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
  return (
    <SettingsPanel head={head} now={now} learn={<LearnGroup entryId={ENTRY_OF_NODE} folds={folds} onLearn={onLearn} />}>
      <button type="button" className="panel-button" onClick={onPickCluster}>
        {CLUSTER_SETTINGS_LABEL}
      </button>
    </SettingsPanel>
  )
}
