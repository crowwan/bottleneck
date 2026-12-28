import type { ChangeEvent, KeyboardEvent } from 'react'
import { formatRate } from '../display/format'
import { ShapeSelect } from '../graph/ShapeSelect'
import { controlsWords } from '../language/words/controls'
import { isLoadShape, type LoadShape } from '../sim/architecture'
import { shapeOptions, shapePoints } from './loadTest'
import { Slider } from './Slider'
import { arrowStep, draggedTraffic, parseTraffic } from './traffic'
import { useDraft } from './useDraft'
import './Controls.css'

type TrafficSliderProps = {
  name: string // 발생원 이름
  value: number // 초당 양(모양의 꼭대기)
  max: number // 슬라이더의 끝(useSliderEnds)
  onSlide(value: number): void // 슬라이더를 끌거나 화살표 키로 움직이는 동안(묶음)
  onSettle(): void // 슬라이더를 놓거나 떠남(묶음을 닫아 한 단계)
}

type TrafficNumberProps = {
  name: string
  value: number
  onChange(value: number): void // 숫자 칸에 넣은 값(한 단계)
}

type TrafficControlProps = TrafficSliderProps &
  TrafficNumberProps & {
    shape: LoadShape // 부하 테스트의 모양
    onShapeChange(shape: LoadShape): void // 모양을 고름(한 단계)
  }

// 발생원 하나의 트래픽: 슬라이더와 숫자 칸(SPEC-002 "아래 조작 줄"), 모양 고르는 칸(SPEC-005). 좁은 화면의 조작 줄과 트래픽 판의 줄 하나다.
// 되돌리기 한 단계(SPEC-003): 숫자 칸 반영 한 번, 슬라이더 끌기 한 번, 화살표 키를 잇달아 누른 것(슬라이더를 떠날 때까지)
export function TrafficControl({ name, value, max, shape, onChange, onSlide, onSettle, onShapeChange }: TrafficControlProps) {
  return (
    <div className="traffic">
      <span className="traffic-name">{name}</span>
      <TrafficSlider name={name} value={value} max={max} onSlide={onSlide} onSettle={onSettle} />
      <TrafficNumber name={name} value={value} onChange={onChange} />
      <ShapeSelect
        name={controlsWords().shapeOf(name)}
        value={shape}
        options={shapeOptions()}
        points={shapePoints(shape)}
        onChange={(next) => {
          if (isLoadShape(next)) onShapeChange(next)
        }}
      />
    </div>
  )
}

// 슬라이더: 눈금 1, 화살표 키 한 번에 10, 끌어 넣은 값은 10 단위다(SPEC-003 AC-30. 화살표 키 · 숫자 칸의 값은 그대로)
export function TrafficSlider({ name, value, max, onSlide, onSettle }: TrafficSliderProps) {
  // 눈금이 1 이라 화살표의 표준 동작은 1 씩이다. 화살표만 가로채 10 씩 움직인다
  function onKey(event: KeyboardEvent<HTMLInputElement>): void {
    const next = arrowStep(event.key, value, max)
    if (next === null) return
    event.preventDefault()
    if (next !== value) onSlide(next)
  }

  return (
    <Slider
      className="traffic-slider"
      label={controlsWords().trafficOf(name)}
      valueText={formatRate(value)}
      value={value}
      max={max}
      onChange={(dragged) => onSlide(draggedTraffic(dragged, max))}
      onKeyDown={onKey}
      onSettle={onSettle}
    />
  )
}

// 숫자 칸: Enter 를 누르거나 칸을 떠날 때 반영한다(치는 중의 1, 12, 120 이 계산에 들어가지 않게).
// 숫자가 아닌 글자는 칸에 들어가지 않고, 비운 채 떠나면 앞 값으로 돌아간다
export function TrafficNumber({ name, value, onChange }: TrafficNumberProps) {
  // 숫자가 아닌 글자는 칸에 들어가지 않아 알릴 것이 없다
  const field = useDraft(String(value), (text) => {
    const next = parseTraffic(text)
    if (next === null) return { ok: false, alert: null }
    onChange(next)
    return { ok: true }
  })

  function onType(event: ChangeEvent<HTMLInputElement>): void {
    const text = event.target.value
    if (text === '' || /^\d+$/.test(text)) field.onTextChange(text)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') field.onCommit()
    // 치던 글자가 있으면 Esc 는 그것만 버린다(카드의 칸과 같다). 없으면 판을 닫거나 고른 것을 푸는 쪽으로 보낸다
    if (event.key === 'Escape' && field.text !== String(value)) {
      event.stopPropagation()
      field.onCancel?.()
    }
  }

  const { rate, requestsPerSecondOf } = controlsWords()
  return (
    <label className="traffic-number">
      {!rate.isAfter && <span>{rate.unit}</span>}
      <input
        type="text"
        inputMode="numeric"
        className="traffic-input"
        aria-label={requestsPerSecondOf(name)}
        value={field.text}
        onChange={onType}
        onKeyDown={onKey}
        onBlur={field.onLeave}
      />
      {rate.isAfter && <span>{rate.unit}</span>}
    </label>
  )
}
