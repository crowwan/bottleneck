import { useState } from 'react'
import { sliderMax } from '../controls/traffic'
import { useDraft, type DraftResult } from '../controls/useDraft'
import { KIND_LABELS } from '../element/kinds'
import type { KindSettings, SimElement } from '../sim/architecture'
import { isProductId } from '../sim/products'
import { rangeOf } from '../sim/validate'
import { linesOf, productOptions, type NumberLine } from './elementLines'
import { NumberField, PanelNote, SelectField, SliderField, SwitchField } from './fields'
import type { EditOutcome, PanelActions } from './panelActions'
import { ElementHead, SettingsPanel } from './SettingsPanel'
import { checkScreenText, fromScreen, rangeText, screenText, toScreen } from './units'

export const MIN_ABOVE_MAX = '최소는 최대보다 클 수 없습니다'

type ElementPanelProps = { element: SimElement; actions: PanelActions }

// 요소를 골랐을 때의 설정 패널(SPEC-003 "설정 패널: 요소"): 이름(고칠 수 있음)·종류, 제품, 종류마다의 줄.
// 부르는 쪽이 요소 id 를 key 로 준다: 다른 요소를 고르면 치던 글자·슬라이더의 끝이 새 요소의 것으로 처음부터 정해진다
export function ElementPanel({ element, actions }: ElementPanelProps) {
  const { id } = element
  // 이름은 비울 수 없다(명령이 받지 않으면 알림 없이 앞 이름으로). 같은 이름은 막지 않는다
  const name = useDraft(element.name, (text) => accepted(actions.edit({ type: 'rename', id, name: text }), () => null))

  function changeProduct(value: string): void {
    if (isProductId(value)) actions.edit({ type: 'changeProduct', id, product: value })
  }

  return (
    <SettingsPanel head={<ElementHead kindLabel={KIND_LABELS[element.kind]} name={name} />}>
      <SelectField label="제품" value={element.product} options={productOptions(element.kind)} onChange={changeProduct} />
      {/* 제품을 바꾸면 줄을 새로 연 것으로 본다(개수 슬라이더의 끝이 새 제품의 값에서 다시 4배) */}
      <ElementLines key={element.product} element={element} actions={actions} />
    </SettingsPanel>
  )
}

function ElementLines({ element, actions }: ElementPanelProps) {
  const setSettings = (change: KindSettings) => ({ type: 'setSettings', id: element.id, change }) as const
  return linesOf(element).map((line) => {
    if (line.type === 'note') return <PanelNote key="note">{line.text}</PanelNote>
    if (line.type === 'switch') {
      return <SwitchField key={line.label} label={line.label} checked={line.checked} onChange={(checked) => actions.edit(setSettings(line.change(checked)))} />
    }
    return <NumberLineField key={line.field} line={line} elementId={element.id} actions={actions} />
  })
}

type NumberLineFieldProps = { line: NumberLine; elementId: string; actions: PanelActions }

// 숫자 줄 하나: 숫자 칸(Enter·떠날 때 반영, 화면 단위), 개수·비율은 슬라이더도(움직이는 동안 반영, 놓을 때 한 단계)
function NumberLineField({ line, elementId, actions }: NumberLineFieldProps) {
  const { field, label, unit, slider } = line
  const screenValue = toScreen(line.value, unit)
  // 개수 슬라이더의 끝: 이 줄을 연 때 값의 4배. 숫자 칸에 더 큰 값을 넣으면 늘고 줄지 않는다(트래픽 슬라이더와 같다)
  const [countMax, setCountMax] = useState(() => sliderMax(screenValue))
  const command = (value: number) => ({ type: 'setSettings', id: elementId, change: line.change(value) }) as const

  const text = useDraft(screenText(line.value, unit), (typed) => {
    const check = checkScreenText(field, unit, typed)
    if (!check.ok) return { ok: false, alert: check.alert }
    return accepted(actions.edit(command(check.value)), (reason) =>
      reason === 'minAboveMax' ? MIN_ABOVE_MAX : rangeText(rangeOf(field), unit),
    )
  })
  // 받은 값이 끝보다 크면 끝을 늘린다(받은 값은 곧 line.value 로 돌아온다)
  if (slider === 'count' && screenValue > countMax) setCountMax(screenValue)

  if (slider === null) return <NumberField label={label} unit={unit ?? undefined} {...text} />
  const suffix = slider === 'count' ? '개' : '%'
  return (
    <SliderField
      label={label}
      unit={unit ?? undefined}
      {...text}
      slider={{
        value: screenValue,
        max: slider === 'count' ? countMax : 100,
        valueText: `${screenValue}${suffix}`,
        onChange: (value) => actions.slide(command(fromScreen(value, unit))),
        onSettle: actions.settle,
      }}
    />
  )
}

// 명령의 답 → 칸의 답. 받지 않았으면 이유에 맞는 알림(없으면 앞 값으로)
function accepted(outcome: EditOutcome, alertOf: (reason: Extract<EditOutcome, { ok: false }>['reason']) => string | null): DraftResult {
  return outcome.ok ? { ok: true } : { ok: false, alert: alertOf(outcome.reason) }
}
