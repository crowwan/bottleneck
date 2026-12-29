import { useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { onlyElementId, selectedElementIds, type Selection } from '../canvas/selection'
import { warningText } from '../canvas/problemText'
import type { EntryId } from '../learn/entries'
import { RegionPanel } from '../region/RegionPanel'
import { firstRegionOf, regionOf, type Architecture, type RegionCode } from '../sim/architecture'
import { regionLabelOf } from '../display/regionNames'
import { warningsOf } from '../sim/validate'
import { ClusterPanel } from './ClusterPanel'
import { ConnectionPanel } from './ConnectionPanel'
import { ElementPanel } from './ElementPanel'
import { ElementsPanel } from './ElementsPanel'
import type { PanelActions } from './panelActions'
import type { RolloutParts } from './PanelLines'
import type { GroupFolds } from './useGroupFolds'

type SelectedPanelProps = {
  architecture: Architecture
  selection: Selection | null
  actions: PanelActions // 패널이 아키텍처를 고치는 길(명령)
  folds: GroupFolds // 펼친 묶음. 다른 요소를 골라도 이어지게 받는 쪽이 갖는다
  // 도는 계산의 것이라 받는다
  badge: ReactNode // 고른 요소의 상태 배지
  now: ReactNode // "지금" 구역. 연결과 여럿을 골랐을 때는 그리지 않는다
  graph?: ReactNode // "그래프" 구역. 그래프에 그릴 요소 하나를 골랐을 때만
  routes?: ReactNode // Route 53 의 카드의 리전마다의 줄. 그 자리가 Route 53 의 줄 목록에만 있어 다른 요소에서는 그려지지 않는다
  events?: ReactNode // 묶음 "Events"(SPEC-023). Deployment 하나나 클러스터를 골랐을 때만 그린다
  rollout?: RolloutParts // Deployment 의 카드의 묶음 "배포"에서 도는 계산의 것(SPEC-024)
  clusterCounts: ReactNode // 클러스터를 고른 패널의 Deployment 와 파드의 수
  regionCost?: ReactNode // 리전을 고른 카드의 시간당 비용
  outageFailures?: ReactNode // 리전을 고른 카드의 이 장애로 실패한 요청의 수(SPEC-020)
  onCopyRegion?(region: string, code: RegionCode): void // 리전(id)을 이 코드로 복제한다
  onRemoveRegion?(region: string): void // 리전(id)을 지운다
  onPickCluster(): void // 클러스터를 고른다(Deployment 의 "클러스터 설정")
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다("더 보기"와 방식 옆 단추, SPEC-011)
  onDuplicate?(): void // 고른 요소를 복제한다(여럿을 골랐을 때의 "복제"). 없으면 단추가 없다
  onDelete?(): void // 고른 것을 지운다(머리의 "지우기"). 없으면 단추가 없다
}

// 고른 것의 카드(SPEC-014 "카드", 칸의 규칙은 SPEC-003 "설정 패널"). 요소는 이름·종류·지금 값·그래프·제품과 종류마다의 줄(ElementPanel),
// 연결은 "앞 → 뒤"·방식과 방식마다의 줄(ConnectionPanel). 둘 다 머리에 "지우기", 맨 아래에 묶음 "알아보기".
// 요소를 여럿 골랐으면 고른 수와 종류마다의 수, "지우기"와 "복제"(ElementsPanel, SPEC-009). 클러스터는 ClusterPanel(SPEC-010), 리전은 RegionPanel(SPEC-018). 고른 것이 없거나 아키텍처에 없으면 아무것도 그리지 않는다
export function SelectedPanel({ architecture, selection, actions, folds, badge, now, graph, routes, events, rollout, clusterCounts, regionCost, outageFailures, onCopyRegion, onRemoveRegion, onPickCluster, onLearn, onDuplicate, onDelete }: SelectedPanelProps) {
  const clusterTitle = useRef<HTMLHeadingElement>(null)
  // 누른 단추가 앞 패널과 함께 사라지므로, 클러스터의 패널을 바로 그려 그 제목에 포커스를 준다
  function openCluster(): void {
    flushSync(onPickCluster)
    clusterTitle.current?.focus()
  }

  switch (selection?.type) {
    case undefined:
      return null
    case 'cluster': {
      const region = architecture.regions.find(({ id }) => id === selection.region)
      return region ? <ClusterPanel key={region.id} titleRef={clusterTitle} counts={clusterCounts} now={now} events={events} region={region} regionName={regionLabelOf(architecture, region.id)} actions={actions} folds={folds} onLearn={onLearn} /> : null
    }
    case 'region': {
      const region = architecture.regions.find(({ id }) => id === selection.id)
      return region ? (
        <RegionPanel
          key={region.id}
          architecture={architecture}
          region={region}
          cost={regionCost}
          outageFailures={outageFailures}
          actions={actions}
          folds={folds}
          onLearn={onLearn}
          onCopy={(code) => onCopyRegion?.(region.id, code)}
          onRemove={() => onRemoveRegion?.(region.id)}
        />
      ) : null
    }
    case 'elements': {
      const elementId = onlyElementId(selection)
      const element = architecture.elements.find((candidate) => candidate.id === elementId)
      // 요소 id 를 key 로: 다른 요소를 고르면 패널의 초안·슬라이더 끝이 그 요소의 것으로 바뀐다
      if (element) {
        // 틀 밖의 것은 이 값을 쓰지 않는다
        const { instanceType } = (regionOf(architecture, element) ?? firstRegionOf(architecture)).cluster.nodes
        const warnings = warningsOf(architecture).filter(({ elementId }) => elementId === element.id).map(({ code }) => warningText(code))
        // Route 53 의 "지금"은 지나가는 양 하나인데 블록에 있고, 카드에는 리전마다의 양이 있다. 카드에 되풀이하지 않는다(SPEC-019)
        const nowOf = element.kind === 'dns' ? undefined : now
        return <ElementPanel key={element.id} element={element} badge={badge} now={nowOf} graph={graph} routes={routes} events={events} rollout={rollout} warnings={warnings} instanceType={instanceType} duration={architecture.duration} actions={actions} folds={folds} onPickCluster={openCluster} onLearn={onLearn} onDelete={onDelete} />
      }

      const ids = selectedElementIds(selection)
      const kinds = architecture.elements.filter(({ id }) => ids.includes(id)).map(({ kind }) => kind)
      return kinds.length > 1 ? <ElementsPanel kinds={kinds} onDuplicate={onDuplicate} onDelete={onDelete} /> : null
    }
    case 'connection': {
      const connection = architecture.connections.find((candidate) => candidate.id === selection.id)
      const from = architecture.elements.find((element) => element.id === connection?.from)
      const to = architecture.elements.find((element) => element.id === connection?.to)
      if (!connection || !from || !to) return null
      // 연결 id 를 key 로: 다른 연결을 고르면 칸의 초안이 그 연결의 것으로 바뀐다
      return (
        <ConnectionPanel
          key={connection.id}
          architecture={architecture}
          connection={connection}
          from={from}
          to={to}
          actions={actions}
          folds={folds}
          onLearn={onLearn}
          onDelete={onDelete}
        />
      )
    }
  }
}
