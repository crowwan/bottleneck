import { useState } from 'react'
import type { EntryId } from '../learn/entries'
import type { SelectLine } from './elementLines'
import { SelectField } from './fields'
import { MethodLearnButton } from './LearnOpener'
import type { PanelActions } from './panelActions'
import { rejectText } from './units'

type SelectLineFieldProps = { line: SelectLine; actions: PanelActions; onLearn(id: EntryId): void }

// 고르는 줄 하나: 고르면 바로 반영(한 단계). 받지 않으면 앞 것이 골라진 채 까닭을 알리고, 다시 고르거나 칸을 떠나면 알림이 사라진다
export function SelectLineField({ line, actions, onLearn }: SelectLineFieldProps) {
  const [alert, setAlert] = useState<string | null>(null)

  function change(value: string): void {
    const command = line.command(value)
    if (command === null) return
    const outcome = actions.edit(command)
    setAlert(outcome.ok ? null : rejectText(outcome.reason, line.field, null))
  }

  return (
    <SelectField
      label={line.label}
      aside={line.learn && <MethodLearnButton entryId={line.learn} onLearn={onLearn} />}
      value={line.value}
      options={line.options}
      onChange={change}
      alert={alert}
      onLeave={() => setAlert(null)}
    />
  )
}
