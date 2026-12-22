// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, ComputeSettings } from './architecture'
import { createState, readResult, step, type SimState } from './step'
import { compute, connect, elementOf, HUNDRED, ONE_SECOND, run, source } from './testing'

// 확인 주기 1초(20걸음), 뜨는 시간 2초(40걸음)
const AUTOSCALE: AutoscaleSettings = {
  enabled: true,
  min: 1,
  max: 5,
  targetUtilization: 0.7,
  interval: 1,
  startupTime: 2,
}

// 발생원 → 컴퓨트(파드 하나당 처리 한도 초당 100). 대기열이 버리지 않게 타임아웃은 60초
function scaled(requestsPerSecond: number, settings: Partial<ComputeSettings> = {}, autoscale: Partial<AutoscaleSettings> = {}) {
  const architecture: Architecture = {
    duration: 300,
    elements: [source('s', requestsPerSecond), compute('c', { ...HUNDRED, ...settings, autoscale: { ...AUTOSCALE, ...autoscale } })],
    connections: [connect('s', 'c', { timeout: 60 })],
  }
  return architecture
}

function countAt(state: SimState): number | null {
  return elementOf(readResult(state), 'c').count
}

// 걸음마다 지금 개수를 모은다(처음 상태는 빼고 1걸음부터)
function countsOver(architecture: Architecture, steps: number): (number | null)[] {
  const counts: (number | null)[] = []
  let state = createState(architecture)
  for (let i = 0; i < steps; i += 1) {
    state = step(architecture, state)
    counts.push(countAt(state))
  }
  return counts
}

describe('SPEC-001 흐름 계산 — 자동 확장', () => {
  it('AC-24 사용률이 기준을 넘은 채 확인 주기가 지나야 개수가 하나 는다(뜨는 시간 0)', () => {
    // 초당 150 ÷ 한도 100 = 사용률 1.5. 1초(20걸음)째 확인에서 하나 늘고 뜨는 시간이 0 이라 바로 들어간다
    const architecture = scaled(150, {}, { startupTime: 0 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(1)
    expect(countAt(run(architecture, ONE_SECOND))).toBe(2)
  })

  it('AC-24 사용률이 기준을 조금만 넘어도(가득 차지 않아도) 늘린다', () => {
    // 초당 80 ÷ 한도 100 = 사용률 0.8 > 기준 0.7
    const architecture = scaled(80, {}, { startupTime: 0 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(1)
    expect(countAt(run(architecture, ONE_SECOND))).toBe(2)
  })

  it('AC-24 늘린 것은 뜨는 시간이 지난 뒤부터 처리 한도에 들어간다', () => {
    // 1초째 확인에서 늘리고, 뜨는 시간 2초 뒤(3초째)부터 처리 한도가 초당 200 이 된다
    const architecture = scaled(150)
    const starting = elementOf(readResult(run(architecture, ONE_SECOND * 3 - 1)), 'c')
    expect(starting.count).toBe(1)
    expect(starting.capacity).toBeCloseTo(100, 10)

    const ready = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'c')
    expect(ready.count).toBe(2)
    expect(ready.capacity).toBeCloseTo(200, 10)
  })

  it('AC-24 뜨는 중인 것이 있어도 사용률이 기준을 넘으면 확인 주기마다 하나씩 더 늘린다', () => {
    // 1초·2초째 확인에서 하나씩 늘려 3초·4초째에 들어간다
    const architecture = scaled(150)
    expect(countAt(run(architecture, ONE_SECOND * 4 - 1))).toBe(2)
    expect(countAt(run(architecture, ONE_SECOND * 4))).toBe(3)
  })

  it('AC-25 개수는 최대를 넘지 않는다', () => {
    // 초당 1,000 이면 파드 10 개가 있어야 하지만 최대 3 에서 멈춘다
    const counts = countsOver(scaled(1000, {}, { max: 3, startupTime: 0 }), ONE_SECOND * 10)
    expect(Math.max(...counts.map((count) => count ?? 0))).toBe(3)
    expect(counts.at(-1)).toBe(3)
  })

  it('AC-25 뜨는 중인 것도 최대에 센다', () => {
    // 최대 2: 1초째에 하나 늘려 뜨는 중이면 2초째 확인에서는 더 늘리지 않는다
    const counts = countsOver(scaled(1000, {}, { max: 2 }), ONE_SECOND * 10)
    expect(counts.at(-1)).toBe(2)
    expect(counts.every((count) => count !== null && count <= 2)).toBe(true)
  })

  it('AC-25 사용률이 기준의 절반 아래면 확인 주기마다 하나 줄고(바로 반영), 최소 아래로 내려가지 않는다', () => {
    // 초당 10 ÷ 한도 400 = 사용률 0.025 < 0.35
    const architecture = scaled(10, { count: 4 }, { min: 2 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(4)
    const reduced = elementOf(readResult(run(architecture, ONE_SECOND)), 'c')
    expect(reduced.count).toBe(3)
    expect(reduced.capacity).toBeCloseTo(300, 10)
    expect(countAt(run(architecture, ONE_SECOND * 2))).toBe(2)
    const counts = countsOver(architecture, ONE_SECOND * 10)
    expect(Math.min(...counts.map((count) => count ?? 0))).toBe(2)
    expect(counts.at(-1)).toBe(2)
  })

  it('AC-25 사용률이 기준의 절반과 기준 사이면 개수가 그대로다', () => {
    // 초당 120 ÷ 한도 200 = 사용률 0.6 (0.35 ~ 0.7)
    const counts = countsOver(scaled(120, { count: 2 }), ONE_SECOND * 10)
    expect(counts.every((count) => count === 2)).toBe(true)
  })

  it('처음 개수는 설정값의 개수를 최소·최대 안으로 맞춘 것이다', () => {
    expect(countAt(createState(scaled(10, { count: 40 }, { max: 30 })))).toBe(30)
    expect(countAt(createState(scaled(10, { count: 1 }, { min: 2 })))).toBe(2)
    expect(countAt(createState(scaled(10, { count: 3 })))).toBe(3)
  })

  it('SPEC-005 결과에 뜨는 중인 개수가 있다: 늘리면 1, 뜨는 시간이 지나면 지금 개수로 옮겨 간다', () => {
    const startingAt = (state: SimState) => elementOf(readResult(state), 'c').starting
    // 확인 1초마다, 뜨는 시간 2초. 3초째에 첫째가 들어가고 셋째가 뜨기 시작한다
    const architecture = scaled(1000)
    expect(startingAt(createState(architecture))).toBe(0)
    expect(startingAt(run(architecture, ONE_SECOND))).toBe(1)
    expect(startingAt(run(architecture, ONE_SECOND * 2))).toBe(2)
    const third = run(architecture, ONE_SECOND * 3)
    expect([countAt(third), startingAt(third)]).toEqual([2, 2])
  })

  it('SPEC-005 뜨는 중인 개수는 자동 확장이 꺼진 컴퓨트면 0, 컴퓨트가 아니면 null 이다', () => {
    const result = readResult(run(scaled(1000, {}, { enabled: false }), ONE_SECOND * 5))
    expect(elementOf(result, 'c').starting).toBe(0)
    expect(elementOf(result, 's').starting).toBeNull()
  })

  it('줄일 때는 뜨는 중인 것부터 없앤다', () => {
    // 1초째에 하나 늘려 뜨는 중(3초째에 들어갈 것). 그 사이 트래픽이 초당 10 으로 내려가 2초째 확인에서 줄인다
    // 뜨는 중인 것을 없애므로 지금 개수는 1 그대로이고, 3초째에도 늘지 않는다
    const busy = scaled(150)
    const quiet = scaled(10)
    const scaledUp = run(busy, ONE_SECOND + 1)
    expect(countAt(scaledUp)).toBe(1)
    const counts: (number | null)[] = []
    let state = scaledUp
    for (let i = 0; i < ONE_SECOND * 4; i += 1) {
      state = step(quiet, state)
      counts.push(countAt(state))
    }
    expect(counts.every((count) => count === 1)).toBe(true)
  })

  it('확인 주기와 뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다', () => {
    // 0.12초 ÷ 0.05초 = 2.4 → 3걸음. 3걸음째 확인에서 늘리고 3걸음 뒤(6걸음째)에 들어간다
    const architecture = scaled(150, {}, { interval: 0.12, startupTime: 0.12 })
    expect(countAt(run(architecture, 5))).toBe(1)
    expect(countAt(run(architecture, 6))).toBe(2)
  })

  it('자동 확장이 꺼져 있으면 개수는 설정값 그대로다', () => {
    const counts = countsOver(scaled(1000, { count: 1 }, { enabled: false }), ONE_SECOND * 10)
    expect(counts.every((count) => count === 1)).toBe(true)
  })

  it('자동 확장이 없는 제품(Lambda)은 개수가 설정값 그대로다', () => {
    const architecture: Architecture = {
      duration: 300,
      elements: [source('s', 1000), compute('w', { count: 30, concurrency: 1, workTime: 0.2 }, 'lambda')],
      connections: [connect('s', 'w', { timeout: 60 })],
    }
    expect(elementOf(readResult(run(architecture, ONE_SECOND * 60)), 'w').count).toBe(30)
  })
})
