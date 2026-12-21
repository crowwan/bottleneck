import type { Selection } from '../canvas/selection'
import { KIND_LABELS, MODE_LABELS } from '../element/kinds'
import { connectionMode, type Architecture } from '../sim/architecture'
import { ConnectionHead, ElementHead, SettingsPanel } from './SettingsPanel'

type SelectedPanelProps = {
  architecture: Architecture
  selection: Selection | null
}

// 고른 것의 설정 패널(SPEC-003 "설정 패널"). 지금은 머리만: 요소는 이름(읽기 전용)·종류, 연결은 "앞 → 뒤"·방식.
// 줄과 이름 고치기·제품은 #61, 연결의 줄과 "지우기"는 #62 가 채운다. 고른 것이 아키텍처에 없으면 안내 한 줄
export function SelectedPanel({ architecture, selection }: SelectedPanelProps) {
  if (selection?.type === 'element') {
    const element = architecture.elements.find((candidate) => candidate.id === selection.id)
    if (element) {
      return <SettingsPanel head={<ElementHead kindLabel={KIND_LABELS[element.kind]} name={readOnlyText(element.name)} readOnly />} />
    }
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

// 읽기 전용 이름 칸: 고칠 수 없으므로 처리기는 아무것도 하지 않는다
function readOnlyText(text: string) {
  const ignore = () => undefined
  return { text, onTextChange: ignore, onCommit: ignore }
}
