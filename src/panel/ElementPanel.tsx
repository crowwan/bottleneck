import { useDraft } from '../controls/useDraft'
import { KIND_LABELS } from '../element/kinds'
import type { NodeSettings, SimElement } from '../sim/architecture'
import { isProductId } from '../sim/products'
import { commandOf, linesOf, productOptions, type ElementChange, type PanelLine } from './elementLines'
import { FieldGroup, PanelNote, SelectField, SwitchField } from './fields'
import { NumberLineField } from './NumberLineField'
import { accepted, type PanelActions } from './panelActions'
import { SelectLineField } from './SelectLineField'
import { ElementHead, SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type ElementPanelProps = {
  element: SimElement
  nodes: NodeSettings // 클러스터의 노드 설정("노드 확장" 묶음)
  actions: PanelActions
  folds: GroupFolds
  onDelete?(): void
}

// 요소를 골랐을 때의 설정 패널(SPEC-003 "설정 패널: 요소"): 이름(고칠 수 있음)·종류, 제품, 종류마다의 줄.
// 부르는 쪽이 요소 id 를 key 로 준다: 다른 요소를 고르면 치던 글자·슬라이더의 끝이 새 요소의 것으로 처음부터 정해진다
export function ElementPanel({ element, nodes, actions, folds, onDelete }: ElementPanelProps) {
  const { id } = element
  // 이름은 비울 수 없다(명령이 받지 않으면 알림 없이 앞 이름으로). 같은 이름은 막지 않는다
  const name = useDraft(element.name, (text) => accepted(actions.edit({ type: 'rename', id, name: text }), () => null))

  function changeProduct(value: string): void {
    if (isProductId(value)) actions.edit({ type: 'changeProduct', id, product: value })
  }

  return (
    <SettingsPanel head={<ElementHead kindLabel={KIND_LABELS[element.kind]} name={name} />} onDelete={onDelete}>
      <SelectField label="제품" value={element.product} options={productOptions(element.kind)} onChange={changeProduct} />
      {/* 제품을 바꾸면 줄을 새로 연 것으로 본다(개수 슬라이더의 끝이 새 제품의 값에서 다시 4배) */}
      <ElementLines key={element.product} element={element} nodes={nodes} actions={actions} folds={folds} />
    </SettingsPanel>
  )
}

function ElementLines({ element, nodes, actions, folds }: Omit<ElementPanelProps, 'onDelete'>) {
  const command = (change: ElementChange) => commandOf(element.id, change)
  const renderLine = (line: PanelLine) => {
    if (line.type === 'group') {
      return (
        <FieldGroup
          key={line.title}
          title={line.title}
          fold={{ summary: line.summary, open: folds.isOpen(line.title), onToggle: () => folds.toggle(line.title) }}
        >
          {line.lines.map(renderLine)}
        </FieldGroup>
      )
    }
    if (line.type === 'note') return <PanelNote key="note">{line.text}</PanelNote>
    if (line.type === 'switch') {
      return <SwitchField key={line.label} label={line.label} checked={line.checked} onChange={(checked) => actions.edit(command(line.change(checked)))} />
    }
    if (line.type === 'select') return <SelectLineField key={line.label} line={line} elementId={element.id} actions={actions} />
    return <NumberLineField key={line.field} line={line} command={(value) => command(line.change(value))} actions={actions} />
  }
  return linesOf(element, nodes).map(renderLine)
}
