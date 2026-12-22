import { useState } from 'react'
import type { SelectLine } from './elementLines'
import { SelectField } from './fields'
import type { PanelActions } from './panelActions'
import { rejectText } from './units'

type SelectLineFieldProps = { line: SelectLine; elementId: string; actions: PanelActions }

// 고르는 줄 하나: 고르면 바로 반영(한 단계). 받지 않으면 앞 것이 골라진 채 까닭을 알리고, 다시 고르거나 칸을 떠나면 알림이 사라진다
export function SelectLineField({ line, elementId, actions }: SelectLineFieldProps) {
  const [alert, setAlert] = useState<string | null>(null)

  function change(value: string): void {
    const command = line.command(elementId, value)
    if (command === null) return
    const outcome = actions.edit(command)
    setAlert(outcome.ok ? null : rejectText(outcome.reason, line.field, null))
  }

  return <SelectField label={line.label} value={line.value} options={line.options} onChange={change} alert={alert} onLeave={() => setAlert(null)} />
}
