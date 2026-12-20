// @vitest-environment node
// 계산 고리: 지난 실제 시간 × 빠르기만큼 고정 걸음을 돈다. 시계와 프레임은 테스트가 넣어 준다(진짜 시간에 기대지 않는다)
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { baselineAt } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createSimLoop, MAX_STEPS_PER_FRAME } from './simLoop'

function startLoop(options: { speed?: number } = {}) {
  const frames = manualFrames()
  const visibility = manualVisibility()
  const loop = createSimLoop(BASELINE_ARCHITECTURE, { frames, visibility, ...options })
  loop.start()
  // 첫 프레임은 시작 시각만 잡는다(걸음 없음)
  frames.advance(0)
  return { loop, frames, visibility }
}

describe('SPEC-002 흐름 보기 — 계산 고리', () => {
  it('AC-1 처음 시각은 0 이고, 프레임이 오면 누르지 않아도 지난 시간이 올라간다', () => {
    const { loop, frames } = startLoop()
    expect(loop.getResult().time).toBe(0)

    frames.advance(200)

    // 200ms ÷ 걸음 50ms = 4걸음
    expect(loop.getResult().time).toBeCloseTo(0.2)
  })

  it('걸음보다 짧은 시간은 버리지 않고 다음 프레임으로 넘긴다', () => {
    const { loop, frames } = startLoop()

    frames.advance(30)
    expect(loop.getResult().time).toBe(0)
    frames.advance(30)
    expect(loop.getResult().time).toBeCloseTo(0.05)
    frames.advance(40)
    expect(loop.getResult().time).toBeCloseTo(0.1)
  })

  it('60프레임(16.7ms 간격)으로 1초가 지나면 계산도 1초(20걸음) 간다', () => {
    const { loop, frames } = startLoop()

    for (let frame = 0; frame < 60; frame += 1) frames.advance(1000 / 60)

    expect(loop.getResult().time).toBeCloseTo(1)
  })

  it('빠르기를 곱한 만큼 간다(4배면 100ms 에 0.4초)', () => {
    const { loop, frames } = startLoop({ speed: 4 })

    frames.advance(100)

    expect(loop.getResult().time).toBeCloseTo(0.4)
  })

  it(`한 프레임에 도는 걸음은 ${MAX_STEPS_PER_FRAME} 걸음까지이고, 밀린 시간은 버린다(화면이 얼지 않게)`, () => {
    const { loop, frames } = startLoop()

    frames.advance(5000)
    expect(loop.getResult().time).toBeCloseTo(MAX_STEPS_PER_FRAME * 0.05)

    // 버린 시간을 다음 프레임에 이어서 따라잡지 않는다
    frames.advance(50)
    expect(loop.getResult().time).toBeCloseTo((MAX_STEPS_PER_FRAME + 1) * 0.05)
  })

  it('16배는 60프레임(한 프레임에 5~6 걸음)에서도 30프레임(10~11 걸음)에서도 걸음 상한에 걸리지 않는다', () => {
    const { loop, frames } = startLoop({ speed: 16 })

    for (let frame = 0; frame < 60; frame += 1) frames.advance(1000 / 60)
    expect(loop.getResult().time).toBeCloseTo(16)

    for (let frame = 0; frame < 30; frame += 1) frames.advance(1000 / 30)
    expect(loop.getResult().time).toBeCloseTo(32)
  })

  it('AC-19 탭이 가려지면 멈추고, 돌아오면 가려진 동안의 시간을 건너뛰지 않고 이어 간다', () => {
    const { loop, frames, visibility } = startLoop()
    frames.advance(200)

    visibility.set(true)
    expect(frames.waiting).toBe(false)
    frames.advance(60_000)
    expect(loop.getResult().time).toBeCloseTo(0.2)

    visibility.set(false)
    // 돌아온 첫 프레임은 시작 시각만 다시 잡는다
    frames.advance(10_000)
    expect(loop.getResult().time).toBeCloseTo(0.2)
    frames.advance(100)
    expect(loop.getResult().time).toBeCloseTo(0.3)
  })

  it('AC-19 탭이 가려진 채로 열리거나 가려진 동안 이어 가기를 해도 프레임을 요청하지 않고, 보이면 그때 시작한다', () => {
    const frames = manualFrames()
    const visibility = manualVisibility()
    visibility.set(true)
    const loop = createSimLoop(BASELINE_ARCHITECTURE, { frames, visibility })

    loop.start()
    loop.setRunning(false)
    loop.setRunning(true)
    expect(frames.waiting).toBe(false)

    visibility.set(false)
    expect(frames.waiting).toBe(true)
  })

  it('걸음이 없는 프레임에는 알리지 않고, 걸음이 있으면 프레임마다 한 번만 알린다', () => {
    const { loop, frames } = startLoop()
    let calls = 0
    loop.subscribe(() => {
      calls += 1
    })

    frames.advance(20)
    expect(calls).toBe(0)
    frames.advance(300)
    expect(calls).toBe(1)
  })

  it('알릴 때까지 같은 결과 객체를 돌려준다(useSyncExternalStore 의 스냅숏)', () => {
    const { loop, frames } = startLoop()
    const first = loop.getResult()

    expect(loop.getResult()).toBe(first)
    frames.advance(100)
    expect(loop.getResult()).not.toBe(first)
  })

  it('멈추면 프레임을 더 요청하지 않고, 다시 돌리면 멈춘 시간을 건너뛰지 않는다(#26 의 멈춤/이어 가기 자리)', () => {
    const { loop, frames } = startLoop()
    frames.advance(100)

    loop.setRunning(false)
    expect(frames.waiting).toBe(false)
    loop.setRunning(true)
    frames.advance(5000)
    frames.advance(100)

    expect(loop.getResult().time).toBeCloseTo(0.2)
  })

  it('처음부터: 시각과 대기열이 0 으로 돌아간다(#26 의 처음부터 자리)', () => {
    const architecture = baselineAt(1500)
    const frames = manualFrames()
    const loop = createSimLoop(architecture, { frames, visibility: manualVisibility(), speed: 16 })
    loop.start()
    frames.advance(0)
    for (let frame = 0; frame < 120; frame += 1) frames.advance(1000 / 60)
    expect(loop.getResult().elements.get('api')?.queue).toBeGreaterThan(0)

    loop.reset()

    expect(loop.getResult().time).toBe(0)
    expect(loop.getResult().elements.get('api')?.queue).toBe(0)
  })

  it('아키텍처를 바꾸면 다음 걸음부터 새 값으로 돌고, 시각과 대기열은 이어진다(#26 의 트래픽 바꾸기 자리)', () => {
    const { loop, frames } = startLoop()
    frames.advance(200)

    loop.setArchitecture(baselineAt(1500))
    expect(loop.getArchitecture().elements[0]).toMatchObject({ settings: { requestsPerSecond: 1500 } })
    frames.advance(50)

    expect(loop.getResult().time).toBeCloseTo(0.25)
    expect(loop.getResult().elements.get('user')?.outgoing).toBe(1500)
  })

  it('끝내면(stop) 프레임과 탭 가림 알림을 모두 놓는다', () => {
    const { loop, frames, visibility } = startLoop()
    expect(visibility.listening).toBe(1)

    loop.stop()
    visibility.set(true)
    visibility.set(false)

    expect(frames.waiting).toBe(false)
    expect(visibility.listening).toBe(0)
  })
})
