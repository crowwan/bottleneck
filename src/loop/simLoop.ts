// 계산 고리 (SPEC-002 기술 메모). 프레임마다 지난 실제 시간 × 빠르기만큼 고정 걸음(STEP_SECONDS)을 돌린다.
// React 를 모르는 작은 저장소다: 화면은 subscribe·getResult 로 결과를 받는다(useSyncExternalStore).
// 시계와 프레임 요청(FrameSource), 탭 가림(Visibility)은 밖에서 넣어 테스트가 진짜 시간에 기대지 않는다
import type { Architecture } from '../sim/architecture'
import { createState, readResult, step, STEP_SECONDS, type SimResult, type SimState } from '../sim/step'

// 한 프레임에 도는 걸음의 끝. 넘게 밀린 시간은 버린다(화면이 얼지 않게, 스펙 "예외와 경계 상황").
// 16배는 60프레임에서 5~6 걸음, 30프레임에서 10~11 걸음이라 여기에 걸리지 않는다. 걸리는 것은 그보다 긴 멈춤이다
export const MAX_STEPS_PER_FRAME = 12

// 프레임 요청. 부른 쪽에 그 프레임의 시각(ms)을 넘긴다 — 이 시각이 고리의 시계다. 브라우저에서는 requestAnimationFrame
export type FrameSource = {
  request(callback: (now: number) => void): number
  cancel(handle: number): void
}

// 탭 가림. 브라우저에서는 document.visibilityState 와 visibilitychange
export type Visibility = {
  hidden(): boolean
  subscribe(listener: () => void): () => void
}

export type SimLoopOptions = {
  frames: FrameSource
  visibility: Visibility
  speed?: number // 빠르기(배). 기본 1
  running?: boolean // 기본 true. false 면 멈춤
}

export type SimLoop = {
  subscribe(listener: () => void): () => void
  getResult(): SimResult // 알릴 때까지 같은 객체
  getArchitecture(): Architecture
  start(): void // 프레임 요청과 탭 가림 듣기를 시작한다
  stop(): void // 모두 놓는다(화면에서 빠질 때)
  setArchitecture(architecture: Architecture): void // 다음 걸음부터 새 아키텍처로. 상태(대기열·시각)는 이어진다(SPEC-001 AC-36)
  setSpeed(speed: number): void
  setRunning(running: boolean): void
  reset(): void // 처음부터: 시각과 대기열을 0 으로
}

export function createSimLoop(initial: Architecture, options: SimLoopOptions): SimLoop {
  const { frames, visibility } = options
  let architecture = initial
  let state: SimState = createState(architecture)
  let result: SimResult = readResult(state)
  let speed = options.speed ?? 1
  let running = options.running ?? true
  let started = false
  let handle: number | null = null
  let last: number | null = null // 앞 프레임의 시각. null 이면 다음 프레임은 시각만 잡는다
  let carry = 0 // 걸음이 되지 못하고 남은 계산 시간(초)
  let stopListening: (() => void) | null = null
  const listeners = new Set<() => void>()

  function publish(): void {
    result = readResult(state)
    for (const listener of listeners) listener()
  }

  function onFrame(now: number): void {
    handle = null
    if (last !== null) {
      carry += ((now - last) / 1000) * speed
      // 0.2 ÷ 0.05 가 3.9999… 가 되지 않게 아주 작은 값을 더해 센다
      const due = Math.floor(carry / STEP_SECONDS + 1e-9)
      const steps = Math.min(due, MAX_STEPS_PER_FRAME)
      carry = steps < due ? 0 : Math.max(0, carry - steps * STEP_SECONDS)
      for (let i = 0; i < steps; i += 1) state = step(architecture, state)
      if (steps > 0) publish()
    }
    last = now
    schedule()
  }

  // 돌고 있고 탭이 보이면 다음 프레임을 요청한다
  function schedule(): void {
    if (!started || !running || visibility.hidden() || handle !== null) return
    handle = frames.request(onFrame)
  }

  // 프레임 요청을 거두고 시각을 잊는다. 다시 돌면 첫 프레임이 시각만 잡으므로 멈춘 동안의 시간을 따라잡지 않는다
  function pause(): void {
    if (handle !== null) frames.cancel(handle)
    handle = null
    last = null
    carry = 0
  }

  function onVisibility(): void {
    if (visibility.hidden()) pause()
    else schedule()
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getResult: () => result,
    getArchitecture: () => architecture,
    start() {
      if (started) return
      started = true
      stopListening = visibility.subscribe(onVisibility)
      schedule()
    },
    stop() {
      started = false
      pause()
      stopListening?.()
      stopListening = null
    },
    setArchitecture(next) {
      architecture = next
    },
    setSpeed(next) {
      speed = next
    },
    setRunning(next) {
      running = next
      if (running) schedule()
      else pause()
    },
    reset() {
      state = createState(architecture)
      carry = 0
      publish()
    },
  }
}
