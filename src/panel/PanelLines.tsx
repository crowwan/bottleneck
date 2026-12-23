import type { EditCommand } from '../edit/commands'
import type { KindSettings, NodeSettings } from '../sim/architecture'
import type { PanelLine } from './elementLines'
import { FieldGroup, PanelNote, SwitchField } from './fields'
import { NumberLineField } from './NumberLineField'
import type { PanelActions } from './panelActions'
import { SelectLineField } from './SelectLineField'
import type { GroupFolds } from './useGroupFolds'

type PanelLinesProps<Change> = {
  lines: readonly PanelLine<Change>[]
  commandOf(change: Change): EditCommand // 줄이 돌려준 값 → 고치는 명령
  actions: PanelActions
  folds: GroupFolds
}

// 줄 목록을 그린다(요소를 고른 패널과 클러스터를 고른 패널이 같이 쓴다)
export function PanelLines<Change extends KindSettings | NodeSettings>({ lines, commandOf, actions, folds }: PanelLinesProps<Change>) {
  const renderLine = (line: PanelLine<Change>) => {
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
      return <SwitchField key={line.label} label={line.label} checked={line.checked} onChange={(checked) => actions.edit(commandOf(line.change(checked)))} />
    }
    if (line.type === 'select') return <SelectLineField key={line.label} line={line} actions={actions} />
    return <NumberLineField key={line.field} line={line} command={(value) => commandOf(line.change(value))} actions={actions} />
  }
  return lines.map(renderLine)
}
