import { useId } from 'react'
import { formatTimes } from '../display/format'
import { SelectBox } from '../panel/fields'
import { DURATION_OPTIONS } from './loadTest'
import { SPEEDS } from './speeds'
import './Controls.css'

// 멈춤 단추의 이름. 끝나서 멈췄으면 마지막 것(SPEC-005 "모양이 끝나면")
const ACTIONS = ['멈춤', '이어 가기', '끝 값으로 이어 가기'] as const

type TimeControlsProps = {
  duration: number // 시험 길이(초)
  onDurationChange(duration: number): void
  running: boolean
  finished: boolean // 부하 테스트가 끝나서 멈췄는가(멈춘 동안만 뜻이 있다)
  onRunningChange(running: boolean): void
  onReset(): void
  speed: number
  onSpeedChange(speed: number): void
}

// 시간 조작: 시험 길이(SPEC-005), 멈춤/이어 가기, 처음부터, 빠르기(SPEC-002 "아래 조작 줄"). 좁은 화면의 것이고, 넓은 화면은 조작 조각(ControlsBar)이다
export function TimeControls({ duration, onDurationChange, running, finished, onRunningChange, onReset, speed, onSpeedChange }: TimeControlsProps) {
  return (
    <div className="time-controls">
      <SelectBox name="시험 길이" value={String(duration)} options={DURATION_OPTIONS} onChange={(value) => onDurationChange(Number(value))} />
      <RunButton running={running} finished={finished} onRunningChange={onRunningChange} />
      <button type="button" className="control-button" onClick={onReset}>
        처음부터
      </button>
      <SpeedChoice speed={speed} onSpeedChange={onSpeedChange} />
    </div>
  )
}

// 이름이 다음 동작으로 바뀐다(눌림 상태는 쓰지 않는다). 글자들을 겹쳐 두어 단추 폭이 바뀌지 않게 한다
export function RunButton({ running, finished, onRunningChange }: Pick<TimeControlsProps, 'running' | 'finished' | 'onRunningChange'>) {
  const action: (typeof ACTIONS)[number] = running ? '멈춤' : finished ? '끝 값으로 이어 가기' : '이어 가기'
  return (
    <button type="button" className="control-button toggle-button" onClick={() => onRunningChange(!running)}>
      {ACTIONS.map((label) => (
        <span key={label} aria-hidden={label !== action} data-shown={label === action}>
          {label}
        </span>
      ))}
    </button>
  )
}

export function SpeedChoice({ speed, onSpeedChange }: Pick<TimeControlsProps, 'speed' | 'onSpeedChange'>) {
  const speedLabel = useId()
  const group = useId()
  return (
    <div className="speed" role="radiogroup" aria-labelledby={speedLabel}>
      <span id={speedLabel} className="speed-label">
        빠르기
      </span>
      {SPEEDS.map((value) => (
        <label key={value} className="speed-option">
          <input type="radio" name={group} value={value} checked={speed === value} onChange={() => onSpeedChange(value)} />
          <span>{formatTimes(value)}</span>
        </label>
      ))}
    </div>
  )
}
