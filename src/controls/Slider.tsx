import type { CSSProperties, KeyboardEvent } from 'react'
import './Slider.css'

type SliderProps = {
  label: string // 보조 기술이 읽는 이름
  valueText: string // 읽는 값("초당 500", "16개")
  value: number
  max: number
  onChange(value: number): void
  // 트래픽은 화살표만 10 씩 움직이려고 키를 가로챈다
  onKeyDown?(event: KeyboardEvent<HTMLInputElement>): void
  // 끌기를 놓거나 슬라이더를 떠날 때(설정 패널: 끌기 한 번·키보드로 움직인 것을 되돌리기 한 단계로 닫는다)
  onSettle?(): void
  // 폭은 놓인 곳이 정한다(트래픽은 --traffic-slider-w, 설정 패널은 줄 폭)
  className?: string
}

// 길(채움·빈 자리)과 손잡이를 직접 그린 표준 슬라이더. 눈금 1, 0 부터 끝까지.
// 아래 조작 줄의 트래픽(SPEC-002)과 설정 패널의 개수·적중률·비율(SPEC-003)이 같이 쓴다
export function Slider({ label, valueText, value, max, onChange, onKeyDown, onSettle, className }: SliderProps) {
  // 길의 채운 쪽(Slider.css 의 --slider-fill-at). 표준 모양을 끄고 그리므로 채움도 직접 넣는다
  const fill: CSSProperties & Record<'--slider-fill', number> = { '--slider-fill': max > 0 ? value / max : 0 }
  return (
    <input
      type="range"
      className={className ? `slider ${className}` : 'slider'}
      aria-label={label}
      aria-valuetext={valueText}
      min={0}
      max={max}
      step={1}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      onKeyDown={onKeyDown}
      onPointerUp={onSettle}
      onBlur={onSettle}
      style={fill}
    />
  )
}
