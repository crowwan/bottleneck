import { useState } from 'react'
import { sliderMax } from '../controls/traffic'
import { useDraft } from '../controls/useDraft'
import type { EditCommand } from '../edit/commands'
import { panelWords } from '../language/words/panel'
import type { EntryId } from '../learn/entries'
import type { NumberLine } from './elementLines'
import { NumberField, SliderField } from './fields'
import { MethodLearnButton } from './LearnOpener'
import { accepted, type PanelActions } from './panelActions'
import { checkScreenText, fromScreen, rejectText, screenText, toScreen, unitText } from './units'

type NumberLineFieldProps = {
  // 줄의 모양(값 이름·레이블·단위·슬라이더·값). 요소의 줄과 연결의 줄이 같이 쓴다
  line: Pick<NumberLine<unknown>, 'field' | 'label' | 'hint' | 'learn' | 'unit' | 'slider' | 'value' | 'max'>
  command(value: number): EditCommand // 받은 값(아키텍처 값) → 고치는 명령
  actions: PanelActions
  onLearn?(id: EntryId): void // 알아보기 창을 그 항목으로 연다. learn 이 있는 줄에만 쓴다
}

// 숫자 줄 하나(요소·연결 패널): 숫자 칸(Enter·떠날 때 반영, 화면 단위), 개수·비율은 슬라이더도(움직이는 동안 반영, 놓을 때 한 단계)
export function NumberLineField({ line, command, actions, onLearn }: NumberLineFieldProps) {
  const { field, label, hint, learn, unit, slider, max } = line
  const screenValue = toScreen(line.value, unit)
  // 개수 슬라이더의 끝: 이 줄을 연 때 값의 4배. 숫자 칸에 더 큰 값을 넣으면 늘고 줄지 않는다(트래픽 슬라이더와 같다)
  const [countMax, setCountMax] = useState(() => sliderMax(screenValue))

  const text = useDraft(screenText(line.value, unit), (typed) => {
    const check = checkScreenText(field, unit, typed, max)
    if (!check.ok) return { ok: false, alert: check.alert }
    return accepted(actions.edit(command(check.value)), (reason) => rejectText(reason, field, unit))
  })
  // 받은 값이 끝보다 크면 끝을 늘린다(받은 값은 곧 line.value 로 돌아온다)
  if (slider === 'count' && screenValue > countMax) setCountMax(screenValue)

  if (slider === null) return <NumberField label={label} hint={hint} aside={learn && onLearn && <MethodLearnButton entryId={learn} onLearn={onLearn} />} unit={unitText(unit)} {...text} />
  return (
    <SliderField
      label={label}
      hint={hint}
      unit={unitText(unit)}
      {...text}
      slider={{
        value: screenValue,
        max: slider === 'count' ? countMax : 100,
        valueText: slider === 'count' ? panelWords().countValue(screenValue) : `${screenValue}%`,
        onChange: (value) => actions.slide(command(fromScreen(value, unit))),
        onSettle: actions.settle,
      }}
    />
  )
}
