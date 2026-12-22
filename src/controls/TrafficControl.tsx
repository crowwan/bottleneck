import { useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { formatCount } from '../display/format'
import { ShapeSelect } from '../graph/ShapeSelect'
import { isLoadShape, type LoadShape } from '../sim/architecture'
import { SHAPE_OPTIONS, shapePoints } from './loadTest'
import { Slider } from './Slider'
import { arrowStep, draggedTraffic, parseTraffic } from './traffic'
import { useDraft } from './useDraft'
import './Controls.css'

type TrafficControlProps = {
  name: string // 발생원 이름
  value: number // 초당 양(모양의 꼭대기)
  shape: LoadShape // 부하 테스트의 모양
  initialMax: number // 슬라이더의 처음 끝(처음 값의 4배)
  onChange(value: number): void // 숫자 칸에 넣은 값(한 단계)
  onSlide(value: number): void // 슬라이더를 끌거나 화살표 키로 움직이는 동안(묶음)
  onSettle(): void // 슬라이더를 놓거나 떠남(묶음을 닫아 한 단계)
  onShapeChange(shape: LoadShape): void // 모양을 고름(한 단계)
}

// 발생원 하나의 트래픽: 슬라이더(눈금 1, 화살표 키 한 번에 10)와 숫자 칸(SPEC-002 "아래 조작 줄"), 모양 고르는 칸(SPEC-005).
// 숫자 칸은 Enter 를 누르거나 칸을 떠날 때 반영한다(치는 중의 1, 12, 120 이 계산에 들어가지 않게).
// 숫자가 아닌 글자는 칸에 들어가지 않고, 비운 채 떠나면 앞 값으로 돌아간다.
// 슬라이더를 끌어 넣은 값은 10 단위다(SPEC-003 AC-30. 화살표 키·숫자 칸의 값은 그대로).
// 되돌리기 한 단계(SPEC-003): 숫자 칸 반영 한 번, 슬라이더 끌기 한 번, 화살표 키를 잇달아 누른 것(슬라이더를 떠날 때까지)
export function TrafficControl({ name, value, shape, initialMax, onChange, onSlide, onSettle, onShapeChange }: TrafficControlProps) {
  // 숫자 칸에 더 큰 값을 넣으면 끝이 늘고, 슬라이더를 내려도 줄지 않는다(끄는 중에 끝이 움직이지 않게)
  const [max, setMax] = useState(initialMax)
  const sliderEnd = Math.max(max, value)
  // 숫자 칸의 초안(Enter·떠날 때 반영, 비운 채면 앞 값으로). 숫자가 아닌 글자는 칸에 들어가지 않아 알릴 것이 없다
  const field = useDraft(String(value), (text) => {
    const next = parseTraffic(text)
    if (next === null) return { ok: false, alert: null }
    setMax((current) => Math.max(current, next))
    onChange(next)
    return { ok: true }
  })

  function onType(event: ChangeEvent<HTMLInputElement>): void {
    const text = event.target.value
    if (text === '' || /^\d+$/.test(text)) field.onTextChange(text)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') field.onCommit()
    if (event.key === 'Escape') field.onCancel?.()
  }

  // 눈금이 1 이라 화살표의 표준 동작은 1 씩이다. 화살표만 가로채 10 씩 움직인다
  function onSliderKey(event: KeyboardEvent<HTMLInputElement>): void {
    const next = arrowStep(event.key, value, sliderEnd)
    if (next === null) return
    event.preventDefault()
    if (next !== value) onSlide(next)
  }

  return (
    <div className="traffic">
      <span className="traffic-name">{name}</span>
      <Slider
        className="traffic-slider"
        label={`${name} 트래픽`}
        valueText={`초당 ${formatCount(value)}`}
        value={value}
        max={sliderEnd}
        onChange={(dragged) => onSlide(draggedTraffic(dragged, sliderEnd))}
        onKeyDown={onSliderKey}
        onSettle={onSettle}
      />
      <label className="traffic-number">
        <span>초당</span>
        <input
          type="text"
          inputMode="numeric"
          className="traffic-input"
          aria-label={`${name} 초당 요청 수`}
          value={field.text}
          onChange={onType}
          onKeyDown={onKey}
          onBlur={field.onLeave}
        />
      </label>
      <ShapeSelect
        name={`${name} 모양`}
        value={shape}
        options={SHAPE_OPTIONS}
        points={shapePoints(shape)}
        onChange={(next) => {
          if (isLoadShape(next)) onShapeChange(next)
        }}
      />
    </div>
  )
}
