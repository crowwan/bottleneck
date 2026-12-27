// @vitest-environment node
// 모양 다섯과 발생원이 보내는 양 (SPEC-005 "모양 다섯")
import { describe, expect, it } from 'vitest'
import { DURATIONS, SHAPES, type Architecture, type LoadShape } from './architecture'
import { seoulOnly } from './products'
import { SHAPE_CORNERS, shapeRatioAt, sourceRateAt } from './shape'
import { createState, readResult, step, STEP_SECONDS } from './step'
import { compute, connect, elementOf, flowOf, HUNDRED, LARGE, ONE_SECOND, run, source, ROOMY_CLUSTER } from './testing'

// 스펙 "모양 다섯" 표: [모양, 시각의 비율, 꼭대기에 대한 비율]. 구간 안과 경계
const SPEC_POINTS: ReadonlyArray<readonly [LoadShape, number, number]> = [
  ['flat', 0, 1],
  ['flat', 0.5, 1],
  ['ramp', 0, 0.25],
  ['ramp', 0.05, 0.25],
  ['ramp', 0.1, 0.25],
  ['ramp', 0.35, 0.625], // 오르는 구간의 가운데
  ['ramp', 0.6, 1],
  ['ramp', 0.7, 1],
  ['ramp', 0.8, 1],
  ['ramp', 0.875, 0.625], // 내리는 구간의 가운데
  ['ramp', 0.95, 0.25],
  ['ramp', 0.99, 0.25],
  ['spike', 0, 0.25],
  ['spike', 0.19, 0.25],
  ['spike', 0.2, 1],
  ['spike', 0.5, 1],
  ['spike', 0.79, 1],
  ['spike', 0.8, 0.25],
  ['spike', 0.9, 0.25],
  ['step', 0, 0.25],
  ['step', 0.1, 0.25],
  ['step', 0.2, 0.5],
  ['step', 0.3, 0.5],
  ['step', 0.4, 0.75],
  ['step', 0.5, 0.75],
  ['step', 0.6, 1],
  ['step', 0.7, 1],
  ['step', 0.8, 0.25],
  ['step', 0.9, 0.25],
  ['burst', 0, 0],
  ['burst', 0.19, 0],
  ['burst', 0.2, 1],
  ['burst', 0.4, 1],
  ['burst', 0.59, 1],
  ['burst', 0.6, 0],
  ['burst', 0.9, 0],
]

// 시험 길이에 닿은 뒤의 값
const END_RATIOS: Readonly<Record<LoadShape, number>> = { flat: 1, ramp: 0.25, spike: 0.25, step: 0.25, burst: 0 }

function sending(shape: LoadShape, duration: number, peak = 400): Architecture {
  return { duration, regions: seoulOnly(ROOMY_CLUSTER), elements: [source('s', peak, shape), compute('c', LARGE)], connections: [connect('s', 'c')] }
}

describe('SPEC-005 부하 테스트 모양 — 모양 값', () => {
  it.each(SPEC_POINTS)('AC-2 %s 의 %d 지점은 꼭대기의 %d 배다', (shape, progress, ratio) => {
    expect(shapeRatioAt(shape, progress)).toBeCloseTo(ratio, 12)
  })

  it.each(SHAPES)('AC-3 %s 는 시험 길이에 닿은 때부터 끝 값이다(일정은 꼭대기, 몰아서는 0, 나머지는 바닥)', (shape) => {
    for (const progress of [1, 1.0001, 2, 100]) expect(shapeRatioAt(shape, progress)).toBe(END_RATIOS[shape])
  })

  it('그 시각의 양은 꼭대기 × 모양 값이고 반올림하지 않는다', () => {
    expect(sourceRateAt({ requestsPerSecond: 333, shape: 'spike', location: 'korea' }, 300, 0)).toBe(83.25)
    expect(sourceRateAt({ requestsPerSecond: 333, shape: 'spike', location: 'korea' }, 300, 60)).toBe(333)
    // 같은 60초도 10분 시험에서는 아직 10% 다
    expect(sourceRateAt({ requestsPerSecond: 333, shape: 'spike', location: 'korea' }, 600, 60)).toBe(83.25)
  })
})

describe('SPEC-005 부하 테스트 모양 — 한 걸음이 보내는 양', () => {
  it.each(DURATIONS)('AC-2·AC-3 길이 %d 초를 끝까지 걸으면 표의 시각마다 결과의 양이 표의 값이다', (duration) => {
    for (const shape of SHAPES) {
      const architecture = sending(shape, duration)
      const expected = new Map(
        SPEC_POINTS.filter(([name]) => name === shape).map(([, progress, ratio]) => [Math.round((progress * duration) / STEP_SECONDS), ratio * 400]),
      )
      expected.set(duration / STEP_SECONDS, END_RATIOS[shape] * 400)
      expected.set((duration + 30) / STEP_SECONDS, END_RATIOS[shape] * 400)
      let state = createState(architecture)
      for (let steps = 0; steps <= (duration + 30) / STEP_SECONDS; steps += 1) {
        if (steps > 0) state = step(architecture, state)
        const amount = expected.get(steps)
        if (amount !== undefined) expect(elementOf(readResult(state), 's').outgoing, `${shape} ${steps}걸음`).toBeCloseTo(amount, 8)
      }
    }
  })

  it('AC-2 경계의 걸음(결과의 시각 1:00)에 뛴 값이고, 바로 앞 걸음은 바닥이다', () => {
    const architecture = sending('spike', 300)
    const before = run(architecture, 60 * ONE_SECOND - 1)
    const at = step(architecture, before)
    expect(elementOf(readResult(before), 's').outgoing).toBe(100)
    expect(readResult(at).time).toBe(60)
    expect(elementOf(readResult(at), 's').outgoing).toBe(400)
    expect(flowOf(readResult(at), 's-c')).toBe(400)
  })

  it('AC-1 일정은 처음(시각 0)부터 시험 길이를 지난 뒤까지 모든 걸음에 꼭대기만큼 보낸다', () => {
    const architecture = sending('flat', 300)
    let state = createState(architecture)
    expect(elementOf(readResult(state), 's').outgoing).toBe(400)
    const amounts = new Set<number>()
    for (let i = 0; i < 310 * ONE_SECOND; i += 1) {
      state = step(architecture, state)
      amounts.add(elementOf(readResult(state), 's').outgoing)
    }
    expect([...amounts]).toEqual([400])
  })

  it('시각 0 의 결과에서 발생원은 모양의 첫 값이고, 아직 걷지 않아 연결의 흐름은 0 이다', () => {
    const result = readResult(createState(sending('step', 300)))
    expect(elementOf(result, 's').outgoing).toBe(100)
    expect(flowOf(result, 's-c')).toBe(0)
  })

  it('AC-4 도는 중에 꼭대기를 바꾸면 다음 걸음부터 새 꼭대기 × 그 시각의 모양 값이고, 시각과 대기열이 이어진다', () => {
    const at = (peak: number): Architecture => ({
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', peak, 'step'), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    })
    // 0~20% 는 25%: 600 → 초당 150, 한도 100 이라 1초에 50 이 쌓인다
    const before = run(at(600), ONE_SECOND)
    expect(elementOf(readResult(before), 'c').queue).toBeCloseTo(50, 6)

    const after = readResult(step(at(800), before))
    expect(after.time).toBeCloseTo(1 + STEP_SECONDS, 10)
    expect(elementOf(after, 's').outgoing).toBe(200)
    expect(elementOf(after, 'c').queue).toBeCloseTo(50 + 100 * STEP_SECONDS, 6)
  })

  it('AC-5 발생원 둘의 모양이 다르면 저마다 제 모양으로 보낸다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('a', 100, 'spike'), source('b', 200, 'step'), source('d', 40), compute('c', LARGE)],
      connections: [connect('a', 'c'), connect('b', 'c'), connect('d', 'c')],
    }
    // 1:15 = 25%: 갑자기는 꼭대기, 계단은 50%
    const result = readResult(run(architecture, 75 * ONE_SECOND))
    expect(elementOf(result, 'a').outgoing).toBe(100)
    expect(elementOf(result, 'b').outgoing).toBe(100)
    expect(elementOf(result, 'd').outgoing).toBe(40)
    expect(elementOf(result, 'c').incoming).toBe(240)
  })

  it('이웃한 꺾이는 시각 사이에서는 모양 모두 곧은 선이다', () => {
    const corners = [0, ...SHAPE_CORNERS, 1]
    for (const shape of SHAPES) {
      for (let index = 1; index < corners.length; index += 1) {
        const [from, to] = [corners[index - 1], corners[index]]
        const at = (share: number) => shapeRatioAt(shape, from + (to - from) * share)
        // 처음에서 가운데까지의 기울기가 그 뒤에도 그대로다
        for (const share of [0.25, 0.75, 0.99]) expect(at(share)).toBeCloseTo(at(0) + (at(0.5) - at(0)) * 2 * share, 9)
      }
    }
  })
})
