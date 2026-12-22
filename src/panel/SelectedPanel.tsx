import { onlyElementId, selectedElementIds, type Selection } from '../canvas/selection'
import type { Architecture } from '../sim/architecture'
import { ClusterPanel } from './ClusterPanel'
import { ConnectionPanel } from './ConnectionPanel'
import { ElementPanel } from './ElementPanel'
import { ElementsPanel } from './ElementsPanel'
import type { PanelActions } from './panelActions'
import { SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type SelectedPanelProps = {
  architecture: Architecture
  selection: Selection | null
  actions: PanelActions // 패널이 아키텍처를 고치는 길(명령)
  folds: GroupFolds // 펼친 묶음. 다른 요소를 골라도 이어지게 받는 쪽이 갖는다
  onDuplicate?(): void // 고른 요소를 복제한다(여럿을 골랐을 때의 "복제"). 없으면 단추가 없다
  onDelete?(): void // 고른 것을 지운다(맨 아래 "지우기"). 없으면 단추가 없다
}

// 고른 것의 설정 패널(SPEC-003 "설정 패널"). 요소는 이름·종류·제품과 종류마다의 줄(ElementPanel),
// 연결은 "앞 → 뒤"·방식과 방식마다의 줄(ConnectionPanel). 둘 다 맨 아래 "지우기".
// 요소를 여럿 골랐으면 고른 수와 종류마다의 수, "복제"(ElementsPanel, SPEC-009). 클러스터는 ClusterPanel(SPEC-010). 고른 것이 아키텍처에 없으면 안내 한 줄
export function SelectedPanel({ architecture, selection, actions, folds, onDuplicate, onDelete }: SelectedPanelProps) {
  switch (selection?.type) {
    case undefined:
      return <SettingsPanel />
    case 'cluster':
      return <ClusterPanel />
    case 'elements': {
      const elementId = onlyElementId(selection)
      const element = architecture.elements.find((candidate) => candidate.id === elementId)
      // 요소 id 를 key 로: 다른 요소를 고르면 패널의 초안·슬라이더 끝이 그 요소의 것으로 바뀐다
      if (element) return <ElementPanel key={element.id} element={element} nodes={architecture.cluster.nodes} actions={actions} folds={folds} onDelete={onDelete} />

      const ids = selectedElementIds(selection)
      const kinds = architecture.elements.filter(({ id }) => ids.includes(id)).map(({ kind }) => kind)
      return kinds.length > 1 ? <ElementsPanel kinds={kinds} onDuplicate={onDuplicate} onDelete={onDelete} /> : <SettingsPanel />
    }
    case 'connection': {
      const connection = architecture.connections.find((candidate) => candidate.id === selection.id)
      const from = architecture.elements.find((element) => element.id === connection?.from)
      const to = architecture.elements.find((element) => element.id === connection?.to)
      if (!connection || !from || !to) return <SettingsPanel />
      // 연결 id 를 key 로: 다른 연결을 고르면 칸의 초안이 그 연결의 것으로 바뀐다
      return (
        <ConnectionPanel
          key={connection.id}
          architecture={architecture}
          connection={connection}
          from={from}
          to={to}
          actions={actions}
          onDelete={onDelete}
        />
      )
    }
  }
}
