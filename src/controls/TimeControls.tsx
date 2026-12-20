import { useId } from 'react'
import './Controls.css'

// 고를 수 있는 빠르기(배)
const SPEEDS = [1, 4, 16] as const

type TimeControlsProps = {
  running: boolean
  onRunningChange(running: boolean): void
  onReset(): void
  speed: number
  onSpeedChange(speed: number): void
}

// 시간 조작: 멈춤/이어 가기, 처음부터, 빠르기(SPEC-002 "아래 조작 줄")
export function TimeControls({ running, onRunningChange, onReset, speed, onSpeedChange }: TimeControlsProps) {
  const speedLabel = useId()
  const group = useId()
  return (
    <div className="time-controls">
      {/* 이름이 다음 동작으로 바뀐다(눌림 상태는 쓰지 않는다). 두 글자를 겹쳐 두어 단추 폭이 바뀌지 않게 한다 */}
      <button type="button" className="control-button toggle-button" onClick={() => onRunningChange(!running)}>
        <span aria-hidden={!running} data-shown={running}>
          멈춤
        </span>
        <span aria-hidden={running} data-shown={!running}>
          이어 가기
        </span>
      </button>
      <button type="button" className="control-button" onClick={onReset}>
        처음부터
      </button>
      <div className="speed" role="radiogroup" aria-labelledby={speedLabel}>
        <span id={speedLabel} className="speed-label">
          빠르기
        </span>
        {SPEEDS.map((value) => (
          <label key={value} className="speed-option">
            <input type="radio" name={group} value={value} checked={speed === value} onChange={() => onSpeedChange(value)} />
            <span>{value}배</span>
          </label>
        ))}
      </div>
    </div>
  )
}
