// @vitest-environment node
// 계산 고리: 지난 실제 시간 × 빠르기만큼 고정 걸음을 돈다. 시계와 프레임은 테스트가 넣어 준다(진짜 시간에 기대지 않는다)
import { describe, expect, it } from 'vitest'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import type { Architecture, ComputeSettings, LoadShape } from '../sim/architecture'
import { PRODUCTS, seoulOnly } from '../sim/products'
import { DEFAULT_HEALTH_CHECK, type HealthCheck, type Outage } from '../sim/failover'
import type { SimResult } from '../sim/step'
import { OLD_LIFECYCLE, connect, compute, dns, HUNDRED, source } from '../sim/testing'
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

  it('SPEC-006 지금 결과를 낸 아키텍처는 고친 뒤에도 앞의 것이고, 걸음이 있거나 처음부터 돌면 새것이 된다', () => {
    const { loop, frames } = startLoop()
    const next = baselineAt(1500)
    loop.setArchitecture(next)
    expect(loop.getSteppedArchitecture()).toBe(BASELINE_ARCHITECTURE)
    frames.advance(50)
    expect(loop.getSteppedArchitecture()).toBe(next)

    const last = baselineAt(700)
    loop.setArchitecture(last)
    loop.reset()
    expect(loop.getSteppedArchitecture()).toBe(last)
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

  it('SPEC-003 SPEC-006 멈춘 채 지웠다가 걸음 없이 되돌린 요소는 처음 상태에서 시작하고, 시각과 다른 요소의 상태는 이어진다', () => {
    const scaled = compute('c', { ...HUNDRED, autoscale: { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1 } })
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: [source('s', 300), scaled, source('t', 150), compute('other', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 }), connect('t', 'other', { timeout: 60 })],
    }
    const frames = manualFrames()
    const loop = createSimLoop(architecture, { frames, visibility: manualVisibility(), speed: 16 })
    loop.start()
    frames.advance(0)
    for (let frame = 0; frame < 60; frame += 1) frames.advance(37.5) // 36초: 파드가 둘 더 생겼다
    loop.setRunning(false)
    const before = loop.getResult()
    expect(before.elements.get('c')?.starting).toBeGreaterThan(0)
    expect(before.elements.get('c')?.queue).toBeGreaterThan(1000)
    expect(before.firstDown).not.toBeNull()

    loop.setArchitecture({
      ...architecture,
      elements: architecture.elements.filter(({ id }) => id !== 'c'),
      connections: architecture.connections.filter(({ to }) => to !== 'c'),
    })
    loop.setArchitecture(architecture)
    expect(loop.getResult().elements.has('c')).toBe(false)
    expect(loop.getResult().time).toBe(before.time)

    loop.setRunning(true)
    frames.advance(0)
    frames.advance(50 / 16)
    const after = loop.getResult()
    expect(after.time).toBeCloseTo(before.time + 0.05)
    // 한 걸음에 쌓이는 것: (300 − 100) × 0.05 = 10
    expect(after.elements.get('c')?.queue).toBeCloseTo(10)
    expect(after.elements.get('c')).toMatchObject({ count: 1, starting: 0 })
    expect(after.elements.get('other')?.queue).toBeCloseTo((before.elements.get('other')?.queue ?? 0) + 2.5)
  })

  it('멈춘 채 먼저 무너진 곳을 지우면 결과에서 바로 빠진다. 지우지 않은 고침은 결과를 바꾸지 않는다', () => {
    const { loop, frames } = startLoop()
    const busy = baselineAt(1500)
    loop.setArchitecture(busy)
    frames.advance(500)
    loop.setRunning(false)
    const before = loop.getResult()
    expect(before.firstDown).toBe('db')
    loop.setArchitecture(baselineAt(700))
    expect(loop.getResult()).toBe(before)

    loop.setArchitecture({
      ...busy,
      elements: busy.elements.filter(({ id }) => id !== 'db'),
      connections: busy.connections.filter(({ from, to }) => from !== 'db' && to !== 'db'),
    })
    expect(loop.getResult().firstDown).toBeNull()
    expect(loop.getResult().elements.get('api')).toEqual(before.elements.get('api'))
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

// 발생원 하나 → 처리 한도 초당 100 인 컴퓨트. 꼭대기 200 이면 바닥(50)에서는 버티고 꼭대기에서는 쌓인다
function loadTest(shape: LoadShape, duration = 300): Architecture {
  return { duration, regions: seoulOnly(), elements: [source('user', 200, shape), compute('api', HUNDRED)], connections: [connect('user', 'api')] }
}

function startTest(architecture: Architecture, speed = 16) {
  const frames = manualFrames()
  const runningChanges: boolean[] = []
  const loop = createSimLoop(architecture, {
    frames,
    visibility: manualVisibility(),
    speed,
    onRunningChange: (running) => runningChanges.push(running),
  })
  loop.start()
  frames.advance(0)
  // 계산의 시각으로 seconds 초. 한 프레임은 10 걸음(걸음 상한 안쪽)
  const runFor = (seconds: number) => {
    for (let left = seconds * 2; left > 0; left -= 1) frames.advance(500 / speed)
  }
  return { loop, frames, runFor, runningChanges }
}

describe('SPEC-005 부하 테스트 — 모양이 끝나면 멈추는 고리', () => {
  it.each([1, 4, 16])('AC-32 "갑자기"로 돌리면 %i배에서도 지난 시간이 정확히 5:00(6000 걸음)에서 멈추고 넘기지 않는다', (speed) => {
    const { loop, frames, runningChanges } = startTest(loadTest('spike'), speed)
    // 한 프레임에 7 걸음이라 끝의 걸음(6000)이 프레임의 가운데에 온다
    const frameMs = 350 / speed
    for (let frame = 0; frame < 857; frame += 1) frames.advance(frameMs)
    expect(loop.getResult().time).toBeCloseTo(5999 * 0.05)
    expect(loop.isFinished()).toBe(false)

    frames.advance(frameMs)

    expect(loop.getResult().time).toBe(300)
    expect(loop.isFinished()).toBe(true)
    expect(runningChanges).toEqual([false])
    expect(frames.waiting).toBe(false)
    frames.advance(60_000)
    expect(loop.getResult().time).toBe(300)
  })

  it('AC-32 길이가 10분이면 10:00 에서 멈춘다', () => {
    const { loop, runFor } = startTest(loadTest('step', 600))

    runFor(700)

    expect(loop.getResult().time).toBe(600)
  })

  it('끝난 것은 마지막 결과와 같이 한 번 알린다', () => {
    const { loop, frames, runFor } = startTest(loadTest('spike'))
    runFor(299.5)
    const seen: Array<{ time: number; finished: boolean }> = []
    loop.subscribe(() => seen.push({ time: loop.getResult().time, finished: loop.isFinished() }))

    frames.advance(500 / 16)

    expect(seen).toEqual([{ time: 300, finished: true }])
  })

  it('AC-34 끝난 뒤 이어 가면 그 시각에서 이어 돌고, 발생원이 바닥을 보내며, 다시 저절로 멈추지 않는다', () => {
    const { loop, frames, runFor, runningChanges } = startTest(loadTest('spike'))
    runFor(301)

    loop.setRunning(true)
    expect(loop.isFinished()).toBe(false)
    frames.advance(0)
    frames.advance(500 / 16)
    expect(loop.getResult().time).toBeCloseTo(300.5)
    expect(loop.getResult().elements.get('user')?.outgoing).toBe(50)

    runFor(400)
    expect(loop.getResult().time).toBeCloseTo(700.5)
    expect(runningChanges).toEqual([false])

    // 이어 가던 중에 멈춘 것은 끝난 것이 아니다
    loop.setRunning(false)
    expect(loop.isFinished()).toBe(false)
  })

  it('AC-35 끝나서 멈춘 채 처음부터를 하면 0:00 에서 바로 돌고, 다시 5:00 에서 멈춘다', () => {
    const { loop, frames, runFor, runningChanges } = startTest(loadTest('spike'))
    runFor(301)

    loop.reset()

    expect(loop.getResult().time).toBe(0)
    expect(loop.isFinished()).toBe(false)
    expect(runningChanges).toEqual([false, true])
    frames.advance(0)
    runFor(301)
    expect(loop.getResult().time).toBe(300)
    expect(loop.isFinished()).toBe(true)
  })

  it('AC-35 그냥 멈춘 채 처음부터를 하면 멈춘 채 0:00 이다', () => {
    const { loop, frames, runFor, runningChanges } = startTest(loadTest('spike'))
    runFor(10)
    loop.setRunning(false)

    loop.reset()

    expect(loop.getResult().time).toBe(0)
    expect(frames.waiting).toBe(false)
    expect(runningChanges).toEqual([])
  })

  it('AC-36 모든 발생원이 "일정"이면 시험 길이를 지나도 멈추지 않는다', () => {
    const { loop, runFor, runningChanges } = startTest(loadTest('flat'))

    runFor(310)

    expect(loop.getResult().time).toBeCloseTo(310)
    expect(runningChanges).toEqual([])
  })

  it('이어지지 않은 발생원만 "일정"이 아니면 멈추지 않는다', () => {
    const flat = loadTest('flat')
    const { loop, runFor } = startTest({ ...flat, elements: [...flat.elements, source('alone', 100, 'spike')] })

    runFor(310)

    expect(loop.getResult().time).toBeCloseTo(310)
  })

  it('발생원이 여럿이면 이어진 것 하나만 "일정"이 아니어도 멈춘다', () => {
    const flat = loadTest('flat')
    const { loop, runFor } = startTest({
      ...flat,
      elements: [...flat.elements, source('batch', 10, 'ramp')],
      connections: [...flat.connections, connect('batch', 'api')],
    })

    runFor(310)

    expect(loop.getResult().time).toBe(300)
  })

  it('끝나서 멈춘 뒤 "일정" 아닌 발생원이 없어지면 끝남이 풀리고 그냥 멈춘 채다', () => {
    const { loop, frames, runFor } = startTest(loadTest('spike'))
    runFor(301)
    let calls = 0
    loop.subscribe(() => {
      calls += 1
    })

    loop.setArchitecture({ duration: 300, regions: seoulOnly(), elements: [compute('api', HUNDRED)], connections: [] })

    expect(loop.isFinished()).toBe(false)
    expect(calls).toBe(1)
    expect(loop.getResult().time).toBe(300)
    expect(frames.waiting).toBe(false)
    // 지운 것을 되돌려도 끝남이 돌아오지 않는다
    loop.setArchitecture(loadTest('spike'))
    expect(loop.isFinished()).toBe(false)
    expect(loop.getResult().time).toBe(300)
    // 그냥 멈춘 것이라 처음부터를 해도 멈춘 채다
    loop.reset()
    expect(frames.waiting).toBe(false)
  })

  it('끝나서 멈춘 뒤 모양·길이가 아닌 것을 고치면 끝난 채다', () => {
    const { loop, runFor } = startTest(loadTest('spike'))
    runFor(301)

    loop.setArchitecture({ ...loadTest('spike'), elements: [source('user', 900, 'spike'), compute('api', HUNDRED)] })

    expect(loop.isFinished()).toBe(true)
    expect(loop.getResult().time).toBe(300)
  })

  it('AC-10 도는 중에 길이가 바뀌면 시각과 대기열이 0 이 되고, 같은 빠르기로 계속 돈다', () => {
    const { loop, frames, runFor, runningChanges } = startTest(loadTest('spike'))
    runFor(100)
    expect(loop.getResult().elements.get('api')?.queue).toBeGreaterThan(0)

    loop.setArchitecture(loadTest('spike', 600))

    expect(loop.getResult().time).toBe(0)
    expect(loop.getResult().elements.get('api')?.queue).toBe(0)
    expect(runningChanges).toEqual([])
    frames.advance(500 / 16)
    expect(loop.getResult().time).toBeCloseTo(0.5)
  })

  it.each([
    { name: '그냥 멈춘', seconds: 100 },
    { name: '끝나서 멈춘', seconds: 301 },
  ])('AC-10 $name 채 길이가 바뀌면 멈춘 채 0:00 이고 끝남은 없다', ({ seconds }) => {
    const { loop, frames, runFor } = startTest(loadTest('spike'))
    runFor(seconds)
    loop.setRunning(false)

    loop.setArchitecture(loadTest('spike', 600))

    expect(loop.getResult().time).toBe(0)
    expect(loop.isFinished()).toBe(false)
    expect(frames.waiting).toBe(false)
  })

  it('AC-11 "일정"으로 길이를 지난 뒤 모양이 바뀌면 0:00 에서 다시 돌고, 이번에는 5:00 에서 멈춘다', () => {
    const { loop, runFor } = startTest(loadTest('flat'))
    runFor(310)

    loop.setArchitecture(loadTest('spike'))

    expect(loop.getResult().time).toBe(0)
    expect(loop.getResult().elements.get('api')?.queue).toBe(0)
    runFor(310)
    expect(loop.getResult().time).toBe(300)
  })

  it('AC-11 끝 값으로 이어 가던 중 모양이 바뀌어도 0:00 에서 다시 돈다', () => {
    const { loop, frames, runFor } = startTest(loadTest('spike'))
    runFor(301)
    loop.setRunning(true)
    frames.advance(0)
    runFor(10)

    loop.setArchitecture(loadTest('ramp'))

    expect(loop.getResult().time).toBe(0)
    runFor(1)
    expect(loop.getResult().time).toBeCloseTo(1)
  })

  it('AC-11 끝나서 멈춘 채 모양이 바뀌면 멈춘 채 0:00 이다', () => {
    const { loop, frames, runFor } = startTest(loadTest('spike'))
    runFor(301)

    loop.setArchitecture(loadTest('ramp'))

    expect(loop.getResult().time).toBe(0)
    expect(loop.isFinished()).toBe(false)
    expect(frames.waiting).toBe(false)
  })

  it('시각이 길이를 지난 뒤 "일정" 아닌 발생원을 잇는 것은 모양 바꾸기가 아니다: 처음부터 돌지도 멈추지도 않는다', () => {
    const flat = loadTest('flat')
    const { loop, runFor } = startTest(flat)
    runFor(310)

    loop.setArchitecture({
      ...flat,
      elements: [...flat.elements, source('batch', 100, 'spike')],
      connections: [...flat.connections, connect('batch', 'api')],
    })
    runFor(10)

    expect(loop.getResult().time).toBeCloseTo(320)
    expect(loop.getResult().elements.get('batch')?.outgoing).toBe(25)
  })

  it('AC-9 시각이 길이에 닿기 전에 모양이 바뀌면 시각과 대기열이 이어진다', () => {
    const { loop, runFor } = startTest(loadTest('spike'))
    runFor(100)
    const queue = loop.getResult().elements.get('api')?.queue

    loop.setArchitecture(loadTest('step'))

    expect(loop.getResult().time).toBeCloseTo(100)
    expect(loop.getResult().elements.get('api')?.queue).toBe(queue)
  })
})

describe('SPEC-020 리전 장애 — 도는 동안 바꾸기', () => {
  const [SEOUL] = seoulOnly()
  const [USER, API, DNS] = [source('user', 100), compute('api', HUNDRED), dns('dns')]
  const withOutage = (outage?: Outage): Architecture => ({ duration: 300, regions: [{ ...SEOUL, ...(outage && { outage }) }], elements: [USER, DNS, API], connections: [connect('user', 'dns'), connect('dns', 'api')] })
  const withCheck = (healthCheck: HealthCheck): Architecture => {
    const architecture = withOutage({ start: 60, length: 120 })
    return { ...architecture, elements: [USER, dns('dns', { healthCheck }), API] }
  }

  // 1초 돌린 뒤 아키텍처를 바꾸고, 그 시각을 돌려준다
  function timeAfterChange(before: Architecture, after: Architecture): number {
    const frames = manualFrames()
    const loop = createSimLoop(before, { frames, visibility: manualVisibility() })
    loop.start()
    frames.advance(0)
    for (let count = 0; count < 10; count += 1) frames.advance(100)
    expect(loop.getResult().time).toBeCloseTo(1)
    loop.setArchitecture(after)
    return loop.getResult().time
  }

  it.each<[string, Architecture, Architecture]>([
    ['장애를 켜면', withOutage(), withOutage({ start: 60, length: 120 })],
    ['장애를 끄면', withOutage({ start: 60, length: 120 }), withOutage()],
    ['시작을 바꾸면', withOutage({ start: 60, length: 120 }), withOutage({ start: 30, length: 120 })],
    ['길이를 바꾸면', withOutage({ start: 60, length: 120 }), withOutage({ start: 60, length: null })],
    ['상태 확인을 끄면', withCheck(DEFAULT_HEALTH_CHECK), withCheck({ ...DEFAULT_HEALTH_CHECK, enabled: false })],
    ['간격을 바꾸면', withCheck(DEFAULT_HEALTH_CHECK), withCheck({ ...DEFAULT_HEALTH_CHECK, interval: 10 })],
    ['임계값을 바꾸면', withCheck(DEFAULT_HEALTH_CHECK), withCheck({ ...DEFAULT_HEALTH_CHECK, threshold: 1 })],
  ])('%s 처음부터 다시 센다', (_, before, after) => {
    expect(timeAfterChange(before, after)).toBe(0)
  })

  it('장애의 값이 그대로면 다른 것을 고쳐도, 장애가 걸린 리전의 요소를 지워도 시각이 이어진다', () => {
    const before = withOutage({ start: 60, length: 120 })
    const copied = withOutage({ start: 60, length: 120 })
    const removed: Architecture = { ...before, elements: [USER], connections: [] }
    const policy: Architecture = { ...before, elements: [USER, dns('dns', { policy: 'failover' }), API] }
    for (const after of [copied, policy, removed]) expect(timeAfterChange(before, after)).toBeCloseTo(1)
  })
})

describe('SPEC-024 롤링 배포 — 고리', () => {
  type Rollout = Partial<NonNullable<ComputeSettings['rollout']>>
  const withRollout = (rollout: Rollout = {}, more: Partial<ComputeSettings> = {}): Architecture => ({
    duration: 300,
    regions: seoulOnly(),
    elements: [source('user', 100), compute('api', { rollout: { enabled: true, start: 60, maxSurge: 25, maxUnavailable: 25, ...rollout }, ...more })],
    connections: [connect('user', 'api')],
  })

  // 1초 돌린 고리
  function ranOneSecond(architecture: Architecture, running = true) {
    const frames = manualFrames()
    const loop = createSimLoop(architecture, { frames, visibility: manualVisibility() })
    loop.start()
    frames.advance(0)
    for (let count = 0; count < 10; count += 1) frames.advance(100)
    expect(loop.getResult().time).toBeCloseTo(1)
    loop.setRunning(running)
    return { loop, frames }
  }
  const rolloutIn = (result: SimResult) => result.elements.get('api')?.rollout

  it.each<[string, Rollout, number]>([
    ['스위치를 끄면 처음부터 다시 센다', { enabled: false }, 0],
    ['시작을 바꾸면 처음부터 다시 센다', { start: 30 }, 0],
    ['maxSurge 를 바꾸면 이어진다', { maxSurge: 50 }, 1],
    ['maxUnavailable 을 바꾸면 이어진다', { maxUnavailable: 0 }, 1],
  ])('AC-2 %s', (_, change, time) => {
    const { loop } = ranOneSecond(withRollout())
    loop.setArchitecture(withRollout(change))
    expect(loop.getResult().time).toBeCloseTo(time)
  })

  it('AC-2 배포를 건 요소를 지우거나 다른 값을 고치면 시각이 이어진다', () => {
    const architecture = withRollout()
    for (const next of [{ ...architecture, elements: architecture.elements.slice(0, 1), connections: [] }, withRollout({}, { workTime: 0.1 })]) {
      const { loop } = ranOneSecond(architecture)
      loop.setArchitecture(next)
      expect(loop.getResult().time).toBeCloseTo(1)
    }
  })

  it('AC-3 "지금 배포"를 부르면 다음 걸음에 시작하고, 아키텍처는 그대로다. 처음부터 다시 돌면 없던 일이다', () => {
    const architecture = withRollout({ enabled: false })
    const { loop, frames } = ranOneSecond(architecture)
    loop.startRollout('api')
    expect(rolloutIn(loop.getResult())).toBeNull()
    frames.advance(50)
    expect(rolloutIn(loop.getResult())).toMatchObject({ state: 'running', updated: 2 })
    expect(loop.getArchitecture()).toBe(architecture)

    loop.reset()
    frames.advance(100)
    expect(rolloutIn(loop.getResult())).toBeNull()
    expect(loop.getResult().requestedRollouts.size).toBe(0)
  })

  it('AC-3 멈춘 동안 부르면 바로 알리고, 다음 한 걸음의 결과가 시작한 모습이다. 이어 가기 전에 처음부터 하면 없던 일이다', () => {
    const { loop, frames } = ranOneSecond(withRollout({ enabled: false }), false)
    let told = 0
    loop.subscribe(() => (told += 1))
    loop.startRollout('api')
    expect(told).toBe(1)
    expect(loop.getResult().time).toBeCloseTo(1)
    expect(loop.getResult().requestedRollouts).toEqual(new Set(['api']))
    expect(rolloutIn(loop.getNextResult())).toMatchObject({ state: 'running', updated: 2 })

    loop.reset()
    expect(rolloutIn(loop.getNextResult())).toBeNull()
    loop.startRollout('api')
    loop.setRunning(true)
    frames.advance(0)
    frames.advance(50)
    expect(rolloutIn(loop.getResult())).toMatchObject({ state: 'running' })
  })

  it('멈춘 동안 부르고 그 요소를 지우면, 되돌려도 배포가 시작하지 않는다', () => {
    const architecture = withRollout({ enabled: false })
    const { loop } = ranOneSecond(architecture, false)
    loop.startRollout('api')
    loop.setArchitecture({ ...architecture, elements: architecture.elements.slice(0, 1), connections: [] })
    loop.setArchitecture(architecture)
    expect(rolloutIn(loop.getNextResult())).toBeNull()
  })
})
