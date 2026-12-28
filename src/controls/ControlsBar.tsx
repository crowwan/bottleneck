import type { ReactNode } from 'react'
import { controlsWords } from '../language/words/controls'
import { RunButton, SpeedChoice } from './TimeControls'
import './Controls.css'

type ControlsBarProps = {
  running: boolean
  finished: boolean // 부하 테스트가 끝나서 멈췄는가
  onRunningChange(running: boolean): void
  onReset(): void
  graph?: ReactNode // 작은 그래프(LiveMiniGraph). 돌 계산이 없는 문제 목록 화면에는 없고 자리만 있다
  elapsed?: ReactNode // 지난 시간 / 시험 길이(ElapsedOfTest). 문제 목록 화면에는 없다
  speed: number
  onSpeedChange(speed: number): void
  children: ReactNode // 트래픽(TrafficPart)
}

// 조작 조각의 한 줄(SPEC-014 "조작 조각"): 멈춤(하나뿐인 채운 단추) · 처음부터 · 작은 그래프 · 지난 시간 · 빠르기 · 트래픽.
// 남는 폭은 작은 그래프의 자리가 갖는다
export function ControlsBar({ running, finished, onRunningChange, onReset, graph, elapsed, speed, onSpeedChange, children }: ControlsBarProps) {
  return (
    <div className="controls-bar">
      <RunButton running={running} finished={finished} onRunningChange={onRunningChange} />
      <button type="button" className="text-button" onClick={onReset}>
        {controlsWords().restart}
      </button>
      <div className="controls-graph-room">{graph}</div>
      {elapsed}
      <SpeedChoice speed={speed} onSpeedChange={onSpeedChange} />
      {children}
    </div>
  )
}
