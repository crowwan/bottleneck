import { useState, type ChangeEvent, type CSSProperties, type KeyboardEvent } from 'react'
import { formatCount } from '../display/format'
import { arrowStep, parseTraffic } from './traffic'
import './Controls.css'

type TrafficControlProps = {
  name: string // 발생원 이름
  value: number // 지금 초당 양
  initialMax: number // 슬라이더의 처음 끝(처음 값의 4배)
  onChange(value: number): void
}

// 발생원 하나의 트래픽: 슬라이더(눈금 1, 화살표 키 한 번에 10)와 숫자 칸(SPEC-002 "아래 조작 줄").
// 숫자 칸은 Enter 를 누르거나 칸을 떠날 때 반영한다(치는 중의 1, 12, 120 이 계산에 들어가지 않게).
// 숫자가 아닌 글자는 칸에 들어가지 않고, 비운 채 떠나면 앞 값으로 돌아간다
export function TrafficControl({ name, value, initialMax, onChange }: TrafficControlProps) {
  // 숫자 칸에 더 큰 값을 넣으면 끝이 늘고, 슬라이더를 내려도 줄지 않는다(끄는 중에 끝이 움직이지 않게)
  const [max, setMax] = useState(initialMax)
  // 치는 중의 글자. null 이면 지금 값을 보인다
  const [draft, setDraft] = useState<string | null>(null)
  const sliderEnd = Math.max(max, value)
  // 길의 채운 쪽(Controls.css 의 --slider-fill-at). 표준 모양을 끄고 그리므로 채움도 직접 넣는다
  const fill: CSSProperties & Record<'--slider-fill', number> = { '--slider-fill': sliderEnd > 0 ? value / sliderEnd : 0 }

  function commit(): void {
    if (draft === null) return
    setDraft(null)
    const next = parseTraffic(draft)
    if (next === null || next === value) return
    setMax((current) => Math.max(current, next))
    onChange(next)
  }

  function onType(event: ChangeEvent<HTMLInputElement>): void {
    const text = event.target.value
    if (text === '' || /^\d+$/.test(text)) setDraft(text)
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === 'Enter') commit()
    if (event.key === 'Escape') setDraft(null)
  }

  // 눈금이 1 이라 화살표의 표준 동작은 1 씩이다. 화살표만 가로채 10 씩 움직인다
  function onSliderKey(event: KeyboardEvent<HTMLInputElement>): void {
    const next = arrowStep(event.key, value, sliderEnd)
    if (next === null) return
    event.preventDefault()
    if (next !== value) onChange(next)
  }

  return (
    <div className="traffic">
      <span className="traffic-name">{name}</span>
      <input
        type="range"
        className="traffic-slider"
        aria-label={`${name} 트래픽`}
        aria-valuetext={`초당 ${formatCount(value)}`}
        min={0}
        max={sliderEnd}
        step={1}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        onKeyDown={onSliderKey}
        style={fill}
      />
      <label className="traffic-number">
        <span>초당</span>
        <input
          type="text"
          inputMode="numeric"
          className="traffic-input"
          aria-label={`${name} 초당 요청 수`}
          value={draft ?? String(value)}
          onChange={onType}
          onKeyDown={onKey}
          onBlur={commit}
        />
      </label>
    </div>
  )
}
