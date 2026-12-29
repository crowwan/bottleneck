import { Fragment, type ReactNode } from 'react'
import type { ConnectionValues, EditCommand } from '../edit/commands'
import type { EntryId } from '../learn/entries'
import type { KindSettings, NodeSettings } from '../sim/architecture'
import type { PanelLine } from './elementLines'
import { FieldGroup, PanelNote, SwitchField } from './fields'
import { MethodLearnButton } from './LearnOpener'
import { NumberLineField } from './NumberLineField'
import type { PanelActions } from './panelActions'
import { SelectLineField } from './SelectLineField'
import type { GroupFolds } from './useGroupFolds'

// 묶음 "배포"(SPEC-024)에서 도는 계산의 것 셋: 맨 위의 줄, 접힌 한 줄(값의 요약을 받아 진행 중이면 바꿔 끼운다), "지금 배포" 단추
export type RolloutParts = {
  readonly status: ReactNode
  readonly summary: (settings: string) => ReactNode
  readonly button: ReactNode
}

type PanelLinesProps<Change> = {
  lines: readonly PanelLine<Change>[]
  commandOf(change: Change): EditCommand // 줄이 돌려준 값 → 고치는 명령
  actions: PanelActions
  folds: GroupFolds
  routes?: ReactNode // Route 53 의 리전마다의 줄(LiveRouteRows). 줄 목록의 'routes' 자리에 온다
  rollout?: RolloutParts // 묶음 "배포"에서 도는 계산의 것
  onLearn(id: EntryId): void // 방식 옆 · 묶음 머리의 단추: 알아보기 창을 그 항목으로 연다
}

// 줄 목록을 그린다(요소 · 클러스터 · 연결의 카드가 같이 쓴다)
export function PanelLines<Change extends KindSettings | NodeSettings | ConnectionValues>({ lines, commandOf, actions, folds, routes, rollout, onLearn }: PanelLinesProps<Change>) {
  const renderLine = (line: PanelLine<Change>) => {
    if (line.type === 'group') {
      return (
        <FieldGroup
          key={line.key}
          title={line.title}
          fold={{ summary: line.key === 'rollout' && rollout ? rollout.summary(line.summary) : line.summary, open: folds.isOpen(line.key), onToggle: () => folds.toggle(line.key) }}
          action={line.learn && <MethodLearnButton entryId={line.learn} onLearn={onLearn} />}
        >
          {line.lines.map(renderLine)}
        </FieldGroup>
      )
    }
    if (line.type === 'routes') return <Fragment key="routes">{routes}</Fragment>
    if (line.type === 'rolloutStatus') return <Fragment key="rolloutStatus">{rollout?.status}</Fragment>
    if (line.type === 'rolloutButton') return <Fragment key="rolloutButton">{rollout?.button}</Fragment>
    if (line.type === 'note') return <PanelNote key={line.text}>{line.text}</PanelNote>
    if (line.type === 'switch') {
      return <SwitchField key={line.label} label={line.label} hint={line.hint} checked={line.checked} onChange={(checked) => actions.edit(commandOf(line.change(checked)))} />
    }
    if (line.type === 'select') return <SelectLineField key={line.label} line={line} actions={actions} onLearn={onLearn} />
    return <NumberLineField key={line.field} line={line} command={(value) => commandOf(line.change(value))} actions={actions} onLearn={onLearn} />
  }
  return lines.map(renderLine)
}
