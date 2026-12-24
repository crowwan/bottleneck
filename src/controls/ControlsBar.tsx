import type { ReactNode } from 'react'
import { RunButton, SpeedChoice } from './TimeControls'
import './Controls.css'

type ControlsBarProps = {
  running: boolean
  finished: boolean // 부하 테스트가 끝나서 멈췄는가
  onRunningChange(running: boolean): void
  onReset(): void
  elapsed?: ReactNode // 지난 시간 / 시험 길이(ElapsedOfTest). 돌 계산이 없는 문제 목록 화면에는 없다
  speed: number
  onSpeedChange(speed: number): void
  children: ReactNode // 트래픽(TrafficPart)
}

// 조작 조각의 한 줄(SPEC-014 "조작 조각"): 멈춤(하나뿐인 채운 단추) · 처음부터 · 작은 그래프 · 지난 시간 · 빠르기 · 트래픽.
// 작은 그래프는 #307 에서 그린다. 그때까지 자리만 있고, 넓은 창의 남는 폭은 이 자리가 갖는다
export function ControlsBar({ running, finished, onRunningChange, onReset, elapsed, speed, onSpeedChange, children }: ControlsBarProps) {
  return (
    <div className="controls-bar">
      <RunButton running={running} finished={finished} onRunningChange={onRunningChange} />
      <button type="button" className="text-button" onClick={onReset}>
        처음부터
      </button>
      <div className="controls-graph-room" />
      {elapsed}
      <SpeedChoice speed={speed} onSpeedChange={onSpeedChange} />
      {children}
    </div>
  )
}
