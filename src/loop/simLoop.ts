// 계산 고리 (SPEC-002 기술 메모). 프레임마다 지난 실제 시간 × 빠르기만큼 고정 걸음(STEP_SECONDS)을 돌린다.
// React 를 모르는 작은 저장소다: 화면은 subscribe·getResult 로 결과를 받는다(useSyncExternalStore).
// 시계와 프레임 요청(FrameSource), 탭 가림(Visibility)은 밖에서 넣어 테스트가 진짜 시간에 기대지 않는다
// 부하 테스트의 끝도 여기서 안다(SPEC-005 "모양이 끝나면"): 시험 길이의 걸음에서 스스로 멈추고, 길이·모양이 바뀌면 처음부터 돈다
import { connectedSourcesOf, type Architecture } from '../sim/architecture'
import { timedValuesChanged } from '../sim/outage'
import { createState, readHappenings, readResult, step, STEP_SECONDS, withoutRemoved, withoutWaiting, withRollout, type Happenings, type SimResult, type SimState } from '../sim/step'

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
  // 고리가 스스로 멈추거나(시험이 끝남) 다시 돌 때(끝난 뒤 처음부터)만 부른다. setRunning 으로 바꾼 것은 알리지 않는다
  onRunningChange?: (running: boolean) => void
}

// 클러스터에 무슨 일이 있던 걸음 하나(SPEC-023)
export type EventfulStep = {
  readonly time: number // 그 걸음의 시각(초). 화면의 지난 시간이다(장애로 늦은 리전의 시계가 아니다)
  readonly architecture: Architecture // 그 걸음을 간 아키텍처
  readonly happenings: Happenings // 리전(id)마다, 비어 있지 않다
}

export type SimLoop = {
  subscribe(listener: () => void): () => void
  // 일이 있던 걸음마다 부른다. 한 프레임에 여러 걸음을 가도 하나씩, 그 프레임의 알림(subscribe)보다 먼저다
  subscribeSteps(listener: (step: EventfulStep) => void): () => void
  getResult(): SimResult // 알리거나 요소를 지운 아키텍처를 받을 때까지 같은 객체
  isFinished(): boolean // 부하 테스트가 끝나서 멈춰 있는가. 바뀌면 subscribe 로 알린다
  getArchitecture(): Architecture
  // 지금 결과를 낸 아키텍처. 멈춘 동안 고친 것은 다음 걸음까지 들어 있지 않다(결과를 그때의 설정값과 견주는 곳이 쓴다)
  getSteppedArchitecture(): Architecture
  // 지금 아키텍처로 한 걸음 가면 될 결과. 걷지는 않는다. 고친 것을 다음 걸음 전에 보일 때 쓴다(SPEC-010 의 클러스터, SPEC-013 의 비용). 부를 때마다 계산한다
  getNextResult(): SimResult
  // getNextResult 와 같되 요소의 대기열이 비어 있었다고 본다(step.ts 의 withoutWaiting). 두 구성에 흐르는 양을 견줄 때 쓴다(SPEC-015 "바꾼 흔적")
  getNextResultWithoutWaiting(): SimResult
  start(): void // 프레임 요청과 탭 가림 듣기를 시작한다
  stop(): void // 모두 놓는다(화면에서 빠질 때)
  // 다음 걸음부터 새 아키텍처로. 상태(대기열·시각)는 이어진다(SPEC-001 AC-36).
  // 지운 요소는 걸음을 기다리지 않고 상태와 결과에서 바로 뺀다(알리지 않는다). 멈춘 채 되돌려도 처음 상태에서 시작한다.
  // 길이나 장애 · 상태 확인의 값(SPEC-020)이 바뀌었거나, 시각이 길이에 닿은 뒤 모양이 바뀌었으면 시각과 대기열을 0 으로(멈춤·빠르기는 그대로, SPEC-005)
  setArchitecture(architecture: Architecture): void
  // "지금 배포"(SPEC-024): 다음 걸음에 그 Deployment(요소 id)의 배포가 시작한다. 아키텍처를 고치지 않아 되돌리기에 들지 않고 처음부터 다시 돌면 없던 일이 된다.
  // 바로 알린다: 멈춘 동안에는 결과의 requestedRollouts 를 보고 화면이 다음 한 걸음(getNextResult)의 모습을 보인다
  startRollout(elementId: string): void
  setSpeed(speed: number): void
  setRunning(running: boolean): void // 끝난 뒤의 true 는 "끝 값으로 이어 가기": 다시 스스로 멈추지 않는다
  reset(): void // 처음부터: 시각과 대기열을 0 으로. 끝나서 멈춘 채였으면 바로 돈다
}

export function createSimLoop(initial: Architecture, options: SimLoopOptions): SimLoop {
  const { frames, visibility, onRunningChange } = options
  let architecture = initial
  let stepped = initial
  let state: SimState = createState(architecture)
  let result: SimResult = readResult(state)
  let speed = options.speed ?? 1
  let running = options.running ?? true
  let finished = false
  let started = false
  let handle: number | null = null
  let last: number | null = null // 앞 프레임의 시각. null 이면 다음 프레임은 시각만 잡는다
  let carry = 0 // 걸음이 되지 못하고 남은 계산 시간(초)
  let stopListening: (() => void) | null = null
  const listeners = new Set<() => void>()
  const stepListeners = new Set<(step: EventfulStep) => void>()

  function notify(): void {
    for (const listener of listeners) listener()
  }

  function walk(): void {
    state = step(architecture, state)
    if (stepListeners.size === 0) return
    const happenings = readHappenings(state)
    if (happenings.size === 0) return
    const eventful = { time: state.steps * STEP_SECONDS, architecture, happenings }
    for (const listener of stepListeners) listener(eventful)
  }

  function publish(): void {
    stepped = architecture
    result = readResult(state)
    notify()
  }

  // 스스로 멈출 때까지 남은 걸음. 시험 길이에 이미 닿았으면(끝 값으로 이어 가는 중) 다시 멈추지 않는다
  function stepsUntilStop(): number {
    const left = lastStepOf(architecture) - state.steps
    return left > 0 && hasLoadTest(architecture) ? left : Infinity
  }

  // 시각과 대기열을 0 으로. 멈춤·빠르기는 그대로다
  function restart(): void {
    state = createState(architecture)
    carry = 0
    finished = false
    publish()
  }

  function onFrame(now: number): void {
    handle = null
    if (last !== null) {
      carry += ((now - last) / 1000) * speed
      // 0.2 ÷ 0.05 가 3.9999… 가 되지 않게 아주 작은 값을 더해 센다
      const due = Math.floor(carry / STEP_SECONDS + 1e-9)
      const untilStop = stepsUntilStop()
      const steps = Math.min(due, MAX_STEPS_PER_FRAME, untilStop)
      carry = steps < due ? 0 : Math.max(0, carry - steps * STEP_SECONDS)
      for (let i = 0; i < steps; i += 1) walk()
      if (steps === untilStop) {
        running = false
        finished = true
        pause()
        publish()
        onRunningChange?.(false)
        return
      }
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
    subscribeSteps(listener) {
      stepListeners.add(listener)
      return () => stepListeners.delete(listener)
    },
    getResult: () => result,
    isFinished: () => finished,
    getArchitecture: () => architecture,
    getSteppedArchitecture: () => stepped,
    getNextResult: () => readResult(step(architecture, state)),
    getNextResultWithoutWaiting: () => readResult(step(architecture, withoutWaiting(architecture, state))),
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
      const previous = architecture
      architecture = next
      const kept = withoutRemoved(next, state)
      if (kept !== state) {
        state = kept
        result = readResult(state)
      }
      const pastEnd = state.steps >= lastStepOf(previous)
      if (next.duration !== previous.duration || (pastEnd && shapeChanged(previous, next)) || timedValuesChanged(previous, next)) {
        restart()
      } else if (finished && !hasLoadTest(next)) {
        // 끝난 시험이 없어졌다: 그냥 멈춤이 된다
        finished = false
        notify()
      }
    },
    startRollout(elementId) {
      state = withRollout(state, elementId)
      result = readResult(state)
      notify()
    },
    setSpeed(next) {
      speed = next
    },
    setRunning(next) {
      running = next
      if (!running) {
        pause()
        return
      }
      schedule()
      if (finished) {
        finished = false
        notify()
      }
    },
    reset() {
      const rerun = finished
      restart()
      if (!rerun) return
      running = true
      schedule()
      onRunningChange?.(true)
    },
  }
}

// 시험 길이에 닿는 걸음(5분이면 6000번째)
function lastStepOf(architecture: Architecture): number {
  return Math.round(architecture.duration / STEP_SECONDS)
}

// 끝이 있는 시험인가: 이어진(나가는 연결이 있는) 발생원 가운데 "일정"이 아닌 것이 있다
function hasLoadTest(architecture: Architecture): boolean {
  return connectedSourcesOf(architecture).some(({ settings }) => settings.shape !== 'flat')
}

// 둘 다에 있는 발생원의 모양이 바뀌었는가. 발생원을 놓거나 지운 것은 모양 바꾸기가 아니다
function shapeChanged(previous: Architecture, next: Architecture): boolean {
  const shapes = new Map(previous.elements.flatMap((element) => (element.kind === 'source' ? [[element.id, element.settings.shape] as const] : [])))
  return next.elements.some((element) => {
    if (element.kind !== 'source') return false
    const before = shapes.get(element.id)
    return before !== undefined && before !== element.settings.shape
  })
}
