import type { ConnectionValues } from '../edit/commands'
import { latencyLineOf, latencySourceText } from '../display/latency'
import { MODE_LABELS } from '../element/kinds'
import type { EntryId } from '../learn/entries'
import { ENTRY_OF_MODE } from '../learn/entryOf'
import { connectionMode, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { connectionLinesOf } from './connectionLines'
import { PanelNote, ShareNote } from './fields'
import { LearnGroup } from './LearnGroup'
import type { PanelActions } from './panelActions'
import { PanelLines } from './PanelLines'
import { ConnectionHead, SettingsPanel } from './SettingsPanel'
import type { GroupFolds } from './useGroupFolds'

type ConnectionPanelProps = {
  architecture: Architecture // 지금 몫은 같은 앞에서 나가는 다른 연결도 본다
  connection: Connection
  from: SimElement
  to: SimElement
  actions: PanelActions
  folds: GroupFolds
  onLearn(id: EntryId): void // 알아보기 창을 그 항목으로 연다
  onDelete?(): void
}

// 연결을 골랐을 때의 카드(SPEC-003 "설정 패널: 연결", SPEC-014 "카드"): "앞 → 뒤"와 방식과 "지우기", 리전을 건너면 지연의 줄(SPEC-018), 방식마다의 줄(connectionLines.ts), 묶음 "알아보기".
// 부르는 쪽이 연결 id 를 key 로 준다: 다른 연결을 고르면 치던 글자가 새 연결의 것으로 처음부터 정해진다
export function ConnectionPanel({ architecture, connection, from, to, actions, folds, onLearn, onDelete }: ConnectionPanelProps) {
  const mode = connectionMode(from.kind, to.kind)
  const setValues = (values: ConnectionValues) => ({ type: 'setConnectionValues', id: connection.id, values }) as const
  const lines = connectionLinesOf(architecture, connection)
  const latency = latencyLineOf(architecture, connection)
  return (
    <SettingsPanel
      head={<ConnectionHead from={from.name} to={to.name} modeLabel={MODE_LABELS[mode]} />}
      onDelete={onDelete}
      learn={<LearnGroup entryId={ENTRY_OF_MODE[mode]} folds={folds} onLearn={onLearn} />}
    >
      {(latency !== null || lines.length > 0) && (
        <>
          {latency !== null && (
            <>
              <PanelNote>{latency}</PanelNote>
              <PanelNote>{latencySourceText(from.kind === 'source')}</PanelNote>
            </>
          )}
          {lines.map((line) =>
            line.type === 'share' ? (
              <ShareNote key="share" count={line.count} share={line.share} />
            ) : (
              <PanelLines key={line.type} lines={[line]} commandOf={setValues} actions={actions} folds={folds} onLearn={onLearn} />
            ),
          )}
        </>
      )}
    </SettingsPanel>
  )
}
