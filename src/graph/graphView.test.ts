// @vitest-environment node
// 기록과 아키텍처 → 그래프가 그릴 값 (SPEC-005 "그래프 띠")
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture, LoadShape } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { compute, connect, HUNDRED, source } from '../sim/testing'
import { summaryOf } from '../summary/summarize'
import { manualFrames, manualVisibility } from '../test/frames'
import { linePath } from './geometry'
import type { GraphData } from './graphData'
import { createGraphHistory, type HistoryPoint } from './history'
import { createGraphReader, graphDataOf, nowMarkerOf } from './graphView'

function userAndServer(rate = 1000, shape: LoadShape = 'flat', duration: Architecture['duration'] = 300): Architecture {
  return { duration, elements: [source('사용자', rate, shape), compute('서버', HUNDRED)], connections: [connect('사용자', '서버')] }
}

function point(at: number, change: Partial<HistoryPoint> = {}): HistoryPoint {
  return { at, traffic: 100, responseTime: 0.1, errorRate: 0, down: false, ...change }
}

// from 초부터 to 초까지 초마다 한 점
function points(from: number, to: number, change: (at: number) => Partial<HistoryPoint> = () => ({})): HistoryPoint[] {
  return Array.from({ length: to - from + 1 }, (_, index) => point(from + index, change(from + index)))
}

// 앱처럼 고리와 기록을 잇고 손으로 넘기는 프레임으로 돌린다
function setup(architecture: Architecture, speed = 16) {
  const frames = manualFrames()
  const loop = createSimLoop(architecture, { frames, visibility: manualVisibility(), speed })
  const history = createGraphHistory(loop)
  loop.start()
  frames.advance(0)
  return {
    loop,
    history,
    pass(seconds: number): void {
      const count = Math.round((seconds * 1000) / (25 * speed))
      for (let i = 0; i < count; i += 1) frames.advance(25)
    },
  }
}

describe('SPEC-005 그래프가 그릴 값 — 시간 축', () => {
  it('AC-17 축은 0 부터 시험 길이까지이고 눈금은 다섯 칸이다(5분은 1분마다, 10분은 2분마다)', () => {
    expect(graphDataOf(userAndServer(), []).axis).toEqual({ start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] })
    expect(graphDataOf(userAndServer(100, 'flat', 600), points(1, 599)).axis).toEqual({ start: 0, end: 600, ticks: [0, 120, 240, 360, 480, 600] })
    expect(graphDataOf(userAndServer(), points(1, 300)).axis.end).toBe(300)
  })

  it('AC-28 시험 길이를 넘어 돌면 축이 밀려 마지막 점이 오른쪽 끝이고, 눈금은 이어진 시각이다', () => {
    expect(graphDataOf(userAndServer(), points(81, 380)).axis).toEqual({ start: 80, end: 380, ticks: [120, 180, 240, 300, 360] })
  })
})

describe('SPEC-005 그래프가 그릴 값 — 트래픽과 올 모양', () => {
  it('AC-18 지난 트래픽은 기록의 점들이고, 고른 요소의 선은 없다', () => {
    const data = graphDataOf(userAndServer(), points(1, 3, (at) => ({ traffic: at * 10 })))

    expect(data.traffic).toEqual([[1, 10], [2, 20], [3, 30]])
    expect(data.picked).toBeNull()
  })

  it('올 모양은 지금부터 축 끝까지이고, 바로 뛰는 곳은 같은 시각의 점 둘이다', () => {
    const upcoming = graphDataOf(userAndServer(1000, 'spike'), points(1, 45)).upcoming

    expect(upcoming[0]).toEqual([45, 250])
    expect(upcoming.filter(([at]) => at === 60)).toEqual([[60, 250], [60, 1000]])
    expect(upcoming.filter(([at]) => at === 240)).toEqual([[240, 1000], [240, 250]])
    expect(upcoming.at(-1)).toEqual([300, 250])
  })

  it('서서히는 올라가는 동안 곧은 선이고, 점이 없으면 0 부터다', () => {
    const upcoming = graphDataOf(userAndServer(1000, 'ramp'), []).upcoming

    expect(upcoming[0]).toEqual([0, 250])
    // 60초(20%)는 바닥에서 꼭대기까지 가는 길의 5분의 1
    expect(upcoming.filter(([at]) => at === 60)).toHaveLength(1)
    expect(upcoming.find(([at]) => at === 60)?.[1]).toBeCloseTo(400)
  })

  it('발생원이 여럿이면 이어진 것만 저마다의 모양으로 더한다', () => {
    const base = userAndServer(1000, 'spike')
    const architecture: Architecture = {
      ...base,
      elements: [...base.elements, source('배치', 100), source('떨어진 것', 5000)],
      connections: [...base.connections, connect('배치', '서버')],
    }
    const upcoming = graphDataOf(architecture, []).upcoming

    expect(upcoming[0]).toEqual([0, 350])
    expect(upcoming.filter(([at]) => at === 60)).toEqual([[60, 350], [60, 1100]])
  })

  it('시험 길이에 닿았거나 넘었으면 올 모양이 없다', () => {
    expect(graphDataOf(userAndServer(1000, 'spike'), points(1, 300)).upcoming).toEqual([])
    expect(graphDataOf(userAndServer(1000, 'spike'), points(81, 380)).upcoming).toEqual([])
  })

  it('위 칸의 눈금은 올 모양까지 보이는 값의 최댓값보다 조금 크다', () => {
    const data = graphDataOf(userAndServer(1000, 'spike'), points(1, 10, () => ({ traffic: 250 })))

    expect(data.max).toBeGreaterThan(1000)
    expect(data.max).toBeLessThan(1500)
  })

  it('꼭대기가 0 이거나 발생원이 없어도 깨지지 않고 선이 바닥에 붙는다', () => {
    const none: Architecture = { duration: 300, elements: [], connections: [] }
    for (const architecture of [userAndServer(0, 'spike'), none]) {
      const data = graphDataOf(architecture, points(1, 3, () => ({ traffic: 0, responseTime: null, errorRate: null })))

      expect(data.max).toBe(0)
      expect(data.response).toEqual({ points: [], max: 0, down: [] })
      expect(linePath(data.traffic, data.axis, data.max)).not.toMatch(/NaN|Infinity/)
      expect(data.upcoming.every(([, rate]) => rate === 0)).toBe(true)
    }
  })
})

describe('SPEC-005 그래프가 그릴 값 — 응답 시간', () => {
  it('보내는 요청이 없어 값이 없는 때는 점에서 뺀다', () => {
    const data = graphDataOf(userAndServer(), points(1, 4, (at) => (at === 2 ? { responseTime: null } : {})))

    expect(data.response.points.map(([at]) => at)).toEqual([1, 3, 4])
  })

  it('AC-23 먼저 무너진 곳이 있는 구간은 그친 시각까지이고, 그치지 않았으면 마지막 점까지다', () => {
    const data = graphDataOf(userAndServer(), points(1, 10, (at) => ({ down: (at >= 3 && at < 6) || at >= 9 })))

    expect(data.response.down).toEqual([{ from: 3, to: 6 }, { from: 9, to: 10 }])
  })
})

describe('SPEC-005 그래프가 그릴 값 — 지금 선과 이름표', () => {
  it('AC-17 지금 선은 지난 시간에 있고, 아직 돌지 않았으면 없다', () => {
    const architecture = userAndServer(50)
    const { loop, pass } = setup(architecture, 1)
    const axis = graphDataOf(architecture, []).axis
    expect(nowMarkerOf(architecture, loop.getResult(), axis)).toBeNull()

    pass(2.5)
    expect(nowMarkerOf(architecture, loop.getResult(), axis)?.at).toBeCloseTo(2.5)
  })

  it('AC-28 축이 밀린 뒤에는 초 사이에서도 지금 선이 축의 오른쪽 끝을 넘지 않는다', () => {
    const architecture = userAndServer(50)
    const { loop, history, pass } = setup(architecture)
    pass(320.4)
    const { axis } = graphDataOf(architecture, history.readPoints(0, Infinity))

    expect(axis.end).toBe(320)
    expect(loop.getResult().time).toBeGreaterThan(320)
    expect(nowMarkerOf(architecture, loop.getResult(), axis)?.at).toBe(320)
  })

  it('AC-23 이름표의 응답 시간·오류율은 위 줄 요약과 같은 글자이고, 오류가 없으면 오류율을 적지 않는다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const { loop, pass } = setup(architecture)
    const axis = graphDataOf(architecture, []).axis
    const marker = () => nowMarkerOf(architecture, loop.getResult(), axis)

    pass(30)
    expect(marker()).toMatchObject({ rate: ['초당 150'], response: `응답 ${summaryOf(architecture, loop.getResult()).responseTime}`, down: false })
    pass(60)
    const summary = summaryOf(architecture, loop.getResult())
    expect(summary.errorRate).not.toBe('0%')
    expect(marker()).toMatchObject({ rate: ['초당 600'], response: `응답 ${summary.responseTime} · 오류 ${summary.errorRate}`, down: true })
  })

  it('보내는 요청이 없으면 이름표도 요약처럼 "—" 다', () => {
    const architecture = userAndServer(0)
    const { loop, pass } = setup(architecture)
    pass(2)

    expect(nowMarkerOf(architecture, loop.getResult(), graphDataOf(architecture, []).axis)).toMatchObject({ rate: ['초당 0'], response: '응답 —' })
  })
})

describe('SPEC-005 그래프가 그릴 값 — 다시 만드는 때', () => {
  function reading(architecture: Architecture) {
    const parts = setup(architecture)
    const read = createGraphReader(parts.history)
    return { ...parts, read }
  }

  it('새 점이 없고 올 모양이 그대로면 같은 객체다(걸음이 있어도, 요소를 옮겨도)', () => {
    const architecture = userAndServer(1000, 'spike')
    const { read, pass } = reading(architecture)
    pass(2)
    const before: GraphData = read(architecture)
    pass(0.4)
    const moved = { ...architecture, elements: architecture.elements.map((element) => ({ ...element, x: element.x + 10 })) }

    expect(read(moved)).toBe(before)
  })

  it('AC-24 도는 중에 모양·꼭대기를 바꾸면 지난 선은 그대로이고 올 모양만 바뀐다', () => {
    const { read, pass } = reading(userAndServer(1000))
    pass(10)
    const before = read(userAndServer(1000))
    for (const next of [userAndServer(2000), userAndServer(1000, 'step')]) {
      const after = read(next)
      expect(after.traffic).toEqual(before.traffic)
      expect(after.upcoming).not.toEqual(before.upcoming)
    }
  })

  it('AC-26 처음부터를 누르면 지난 선이 비고 올 모양은 0 부터다', () => {
    const architecture = userAndServer(1000)
    const { loop, read, pass } = reading(architecture)
    pass(10)
    expect(read(architecture).traffic).toHaveLength(10)

    loop.reset()
    expect(read(architecture)).toMatchObject({ traffic: [], response: { points: [], down: [] } })
    expect(read(architecture).upcoming[0][0]).toBe(0)
  })

  it('AC-10 길이를 바꾸면 비고 축이 새 길이다', () => {
    const { loop, history, read, pass } = reading(userAndServer(1000))
    pass(10)
    const longer = userAndServer(1000, 'flat', 600)
    loop.setArchitecture(longer)
    history.setArchitecture(longer)

    expect(read(longer)).toMatchObject({ traffic: [], axis: { start: 0, end: 600 } })
  })
})
