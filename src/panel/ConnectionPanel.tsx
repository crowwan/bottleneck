import type { ConnectionValues } from '../edit/commands'
import { MODE_LABELS } from '../element/kinds'
import { connectionMode, type Architecture, type Connection, type SimElement } from '../sim/architecture'
import { connectionLinesOf } from './connectionLines'
import { PanelNote, ShareNote } from './fields'
import { NumberLineField } from './NumberLineField'
import type { PanelActions } from './panelActions'
import { ConnectionHead, SettingsPanel } from './SettingsPanel'

type ConnectionPanelProps = {
  architecture: Architecture // 지금 몫은 같은 앞에서 나가는 다른 연결도 본다
  connection: Connection
  from: SimElement
  to: SimElement
  actions: PanelActions
  onDelete?(): void
}

// 연결을 골랐을 때의 설정 패널(SPEC-003 "설정 패널: 연결"): "앞 → 뒤"와 방식, 방식마다의 줄(connectionLines.ts), 맨 아래 "지우기".
// 부르는 쪽이 연결 id 를 key 로 준다: 다른 연결을 고르면 치던 글자가 새 연결의 것으로 처음부터 정해진다
export function ConnectionPanel({ architecture, connection, from, to, actions, onDelete }: ConnectionPanelProps) {
  const setValues = (values: ConnectionValues) => ({ type: 'setConnectionValues', id: connection.id, values }) as const
  return (
    <SettingsPanel head={<ConnectionHead from={from.name} to={to.name} modeLabel={MODE_LABELS[connectionMode(from.kind, to.kind)]} />} onDelete={onDelete}>
      {connectionLinesOf(architecture, connection).map((line) => {
        if (line.type === 'note') return <PanelNote key="note">{line.text}</PanelNote>
        if (line.type === 'share') return <ShareNote key="share" count={line.count} share={line.share} />
        return <NumberLineField key={line.field} line={line} command={(value) => setValues(line.change(value))} actions={actions} />
      })}
    </SettingsPanel>
  )
}
