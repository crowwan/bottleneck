import type { Selection } from '../canvas/selection'
import type { Architecture } from '../sim/architecture'
import { ConnectionPanel } from './ConnectionPanel'
import { ElementPanel } from './ElementPanel'
import type { PanelActions } from './panelActions'
import { SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type SelectedPanelProps = {
  architecture: Architecture
  selection: Selection | null
  actions: PanelActions // 패널이 아키텍처를 고치는 길(명령)
  folds: GroupFolds // 펼친 묶음. 다른 요소를 골라도 이어지게 받는 쪽이 갖는다
  onDelete?(): void // 고른 것을 지운다(맨 아래 "지우기"). 없으면 단추가 없다
}

// 고른 것의 설정 패널(SPEC-003 "설정 패널"). 요소는 이름·종류·제품과 종류마다의 줄(ElementPanel),
// 연결은 "앞 → 뒤"·방식과 방식마다의 줄(ConnectionPanel). 둘 다 맨 아래 "지우기". 고른 것이 아키텍처에 없으면 안내 한 줄
export function SelectedPanel({ architecture, selection, actions, folds, onDelete }: SelectedPanelProps) {
  if (selection?.type === 'element') {
    const element = architecture.elements.find((candidate) => candidate.id === selection.id)
    // 요소 id 를 key 로: 다른 요소를 고르면 패널의 초안·슬라이더 끝이 그 요소의 것으로 바뀐다
    if (element) return <ElementPanel key={element.id} element={element} actions={actions} folds={folds} onDelete={onDelete} />
  }
  if (selection?.type === 'connection') {
    const connection = architecture.connections.find((candidate) => candidate.id === selection.id)
    const from = architecture.elements.find((element) => element.id === connection?.from)
    const to = architecture.elements.find((element) => element.id === connection?.to)
    if (connection && from && to) {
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
  return <SettingsPanel />
}
