import type { Selection } from '../canvas/selection'
import { MODE_LABELS } from '../element/kinds'
import { connectionMode, type Architecture } from '../sim/architecture'
import { ElementPanel } from './ElementPanel'
import type { PanelActions } from './panelActions'
import { ConnectionHead, SettingsPanel } from './SettingsPanel'

type SelectedPanelProps = {
  architecture: Architecture
  selection: Selection | null
  actions: PanelActions // 패널이 아키텍처를 고치는 길(명령)
}

// 고른 것의 설정 패널(SPEC-003 "설정 패널"). 요소는 이름·종류·제품과 종류마다의 줄(ElementPanel),
// 연결은 지금은 머리만("앞 → 뒤"·방식). 연결의 줄과 "지우기"는 #62 가 채운다. 고른 것이 아키텍처에 없으면 안내 한 줄
export function SelectedPanel({ architecture, selection, actions }: SelectedPanelProps) {
  if (selection?.type === 'element') {
    const element = architecture.elements.find((candidate) => candidate.id === selection.id)
    // 요소 id 를 key 로: 다른 요소를 고르면 패널의 초안·슬라이더 끝이 그 요소의 것으로 바뀐다
    if (element) return <ElementPanel key={element.id} element={element} actions={actions} />
  }
  if (selection?.type === 'connection') {
    const connection = architecture.connections.find((candidate) => candidate.id === selection.id)
    const from = architecture.elements.find((element) => element.id === connection?.from)
    const to = architecture.elements.find((element) => element.id === connection?.to)
    if (from && to) {
      return <SettingsPanel head={<ConnectionHead from={from.name} to={to.name} modeLabel={MODE_LABELS[connectionMode(from.kind, to.kind)]} />} />
    }
  }
  return <SettingsPanel />
}
