// @vitest-environment node
// 기록과 아키텍처 → 그래프가 그릴 값 (SPEC-005 "그래프 띠")
import { describe, expect, it } from 'vitest'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture, LoadShape, SimElement } from '../sim/architecture'
import { exampleById } from '../sim/examples'
import { seoulOnly } from '../sim/products'
import { dns, compute, connect, db, HUNDRED, loadBalancer, queue, source } from '../sim/testing'
import { summaryOf } from '../summary/summarize'
import { regionOutage, routedRegions, twoRegions } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { linePath } from './geometry'
import type { ElementData, GraphMarkerData, OverviewData } from './graphData'
import { createGraphHistory, type ElementPoint, type GraphHistory, type HistoryPoint, type NodeUp } from './history'
import { behindTimeOf, createElementReader, createOverviewReader, elementDataOf, elementNowOf, elementPointerOf, overviewDataOf, overviewNowOf, overviewPointerOf, pickedElementOf } from './graphView'

function userAndServer(rate = 1000, shape: LoadShape = 'flat', duration: Architecture['duration'] = 300): Architecture {
  return { duration, regions: seoulOnly(), elements: [source('사용자', rate, shape), compute('서버', HUNDRED)], connections: [connect('사용자', '서버')] }
}

function point(at: number, change: Partial<HistoryPoint> = {}): HistoryPoint {
  return { at, traffic: 100, responseTime: 0.1, errorRate: 0, down: false, ...change }
}

function elementOf(architecture: Architecture, id: string): SimElement {
  const element = pickedElementOf(architecture, id)
  if (element === null) throw new Error(`그래프에 그릴 요소가 아니다: ${id}`)
  return element
}

// from 초부터 to 초까지 초마다 한 점
function points(from: number, to: number, change: (at: number) => Partial<HistoryPoint> = () => ({})): HistoryPoint[] {
  return Array.from({ length: to - from + 1 }, (_, index) => point(from + index, change(from + index)))
}

function elementPoint(at: number, change: Partial<ElementPoint> = {}): ElementPoint {
  return { at, incoming: 100, capacity: 200, count: null, starting: null, unplaced: null, queue: 0, ...change }
}

// 이름표의 글자만. 어느 선의 이름인지는 따로 본다
function textsOf(marker: GraphMarkerData | null): string[] | undefined {
  return marker?.rate.map(({ text }) => text)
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
    expect(overviewDataOf(userAndServer(), []).axis).toEqual({ start: 0, end: 300, ticks: [0, 60, 120, 180, 240, 300] })
    expect(overviewDataOf(userAndServer(100, 'flat', 600), points(1, 599)).axis).toEqual({ start: 0, end: 600, ticks: [0, 120, 240, 360, 480, 600] })
    expect(overviewDataOf(userAndServer(), points(1, 300)).axis.end).toBe(300)
  })

  it('AC-28 시험 길이를 넘어 돌면 축이 밀려 마지막 점이 오른쪽 끝이고, 눈금은 이어진 시각이다', () => {
    expect(overviewDataOf(userAndServer(), points(81, 380)).axis).toEqual({ start: 80, end: 380, ticks: [120, 180, 240, 300, 360] })
  })
})

describe('SPEC-005 그래프가 그릴 값 — 트래픽과 올 모양', () => {
  it('AC-18 지난 트래픽은 기록의 점들이다', () => {
    const data = overviewDataOf(userAndServer(), points(1, 3, (at) => ({ traffic: at * 10 })))

    expect(data.traffic).toEqual([[1, 10], [2, 20], [3, 30]])
  })

  it('올 모양은 지금부터 축 끝까지이고, 바로 뛰는 곳은 같은 시각의 점 둘이다', () => {
    const upcoming = overviewDataOf(userAndServer(1000, 'spike'), points(1, 45)).upcoming

    expect(upcoming[0]).toEqual([45, 250])
    expect(upcoming.filter(([at]) => at === 60)).toEqual([[60, 250], [60, 1000]])
    expect(upcoming.filter(([at]) => at === 240)).toEqual([[240, 1000], [240, 250]])
    expect(upcoming.at(-1)).toEqual([300, 250])
  })

  it('서서히는 올라가는 동안 곧은 선이고, 점이 없으면 0 부터다', () => {
    const upcoming = overviewDataOf(userAndServer(1000, 'ramp'), []).upcoming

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
    const upcoming = overviewDataOf(architecture, []).upcoming

    expect(upcoming[0]).toEqual([0, 350])
    expect(upcoming.filter(([at]) => at === 60)).toEqual([[60, 350], [60, 1100]])
  })

  it('SPEC-005 "몰아서"의 올 모양은 0 에서 바로 뛰었다가 0 으로 바로 내려와 축 끝까지 0 이다', () => {
    const { upcoming } = overviewDataOf(userAndServer(300, 'burst'), [])
    expect(upcoming.filter(([at]) => at === 60 || at === 180)).toEqual([[60, 0], [60, 300], [180, 300], [180, 0]])
    expect(upcoming.at(0)).toEqual([0, 0])
    expect(upcoming.at(-1)).toEqual([300, 0])
  })

  it('시험 길이에 닿았거나 넘었으면 올 모양이 없다', () => {
    expect(overviewDataOf(userAndServer(1000, 'spike'), points(1, 300)).upcoming).toEqual([])
    expect(overviewDataOf(userAndServer(1000, 'spike'), points(81, 380)).upcoming).toEqual([])
  })

  it('위 칸의 눈금은 올 모양까지 보이는 값의 최댓값보다 조금 크다', () => {
    const data = overviewDataOf(userAndServer(1000, 'spike'), points(1, 10, () => ({ traffic: 250 })))

    expect(data.max).toBeGreaterThan(1000)
    expect(data.max).toBeLessThan(1500)
  })

  it('꼭대기가 0 이거나 발생원이 없어도 깨지지 않고 선이 바닥에 붙는다', () => {
    const none: Architecture = { duration: 300, regions: seoulOnly(), elements: [], connections: [] }
    for (const architecture of [userAndServer(0, 'spike'), none]) {
      const data = overviewDataOf(architecture, points(1, 3, () => ({ traffic: 0, responseTime: null, errorRate: null })))

      expect(data.max).toBe(0)
      expect(data.response).toEqual({ lines: [], max: 0, down: [] })
      expect(linePath(data.traffic, data.axis, data.max)).not.toMatch(/NaN|Infinity/)
      expect(data.upcoming.every(([, rate]) => rate === 0)).toBe(true)
    }
  })
})

describe('SPEC-005 그래프가 그릴 값 — 응답 시간', () => {
  it('보내는 요청이 없어 값이 없는 때에서 선이 끊긴다(앞뒤를 잇지 않는다)', () => {
    const data = overviewDataOf(userAndServer(), points(1, 6, (at) => (at === 3 || at === 4 ? { responseTime: null } : {})))

    expect(data.response.lines.map((line) => line.map(([at]) => at))).toEqual([[1, 2], [5, 6]])
  })

  it('AC-23 먼저 무너진 곳이 있는 구간은 그친 시각까지이고, 그치지 않았으면 마지막 점까지다', () => {
    const data = overviewDataOf(userAndServer(), points(1, 10, (at) => ({ down: (at >= 3 && at < 6) || at >= 9 })))

    expect(data.response.down).toEqual([{ from: 3, to: 6 }, { from: 9, to: 10 }])
  })
})

describe('SPEC-005 그래프가 그릴 값 — 지금 선과 이름표', () => {
  it('AC-17 지금 선은 지난 시간에 있고, 아직 돌지 않았으면 없다', () => {
    const architecture = userAndServer(50)
    const { loop, pass } = setup(architecture, 1)
    const axis = overviewDataOf(architecture, []).axis
    expect(overviewNowOf(architecture, loop.getResult(), axis)).toBeNull()

    pass(2.5)
    expect(overviewNowOf(architecture, loop.getResult(), axis)?.at).toBeCloseTo(2.5)
  })

  it('AC-28 축이 밀린 뒤에는 초 사이에서도 지금 선이 축의 오른쪽 끝을 넘지 않는다', () => {
    const architecture = userAndServer(50)
    const { loop, history, pass } = setup(architecture)
    pass(320.4)
    const { axis } = overviewDataOf(architecture, history.readPoints(0, Infinity))

    expect(axis.end).toBe(320)
    expect(loop.getResult().time).toBeGreaterThan(320)
    expect(overviewNowOf(architecture, loop.getResult(), axis)?.at).toBe(320)
  })

  it('AC-23 이름표의 응답 시간·오류율은 위 줄 요약과 같은 글자이고, 오류가 없으면 오류율을 적지 않는다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const { loop, pass } = setup(architecture)
    const axis = overviewDataOf(architecture, []).axis
    const marker = () => overviewNowOf(architecture, loop.getResult(), axis)

    pass(30)
    expect(marker()).toMatchObject({ rate: [{ text: '초당 150' }], response: `응답 ${summaryOf(architecture, loop.getResult()).responseTime}`, down: false })
    pass(60)
    const summary = summaryOf(architecture, loop.getResult())
    expect(summary.errorRate).not.toBe('0%')
    expect(marker()).toMatchObject({ rate: [{ text: '초당 600' }], response: `응답 ${summary.responseTime} · 오류 ${summary.errorRate}`, down: true })
  })

  it('보내는 요청이 없으면 이름표도 요약처럼 "—" 다', () => {
    const architecture = userAndServer(0)
    const { loop, pass } = setup(architecture)
    pass(2)

    expect(overviewNowOf(architecture, loop.getResult(), overviewDataOf(architecture, []).axis)).toMatchObject({ rate: [{ text: '초당 0' }], response: '응답 —' })
  })
})

describe('SPEC-014 전체의 이름표 — 선의 이름', () => {
  const { architecture } = exampleById('autoscaleApi')

  it('AC-34 이름을 붙이면 지금 이름표는 값 대신 선의 이름이고(트래픽 · 올 모양), 올 모양이 없으면 그 이름도 없다', () => {
    const { loop, pass } = setup(architecture)
    const { axis } = overviewDataOf(architecture, [])
    const now = () => overviewNowOf(architecture, loop.getResult(), axis, { named: true })

    pass(90)
    expect(now()).toMatchObject({ rate: [{ line: 'traffic', text: '트래픽' }, { line: 'upcoming', text: '올 모양' }], response: '응답 3.0초 · 오류 50%', down: true })
    pass(210)
    expect(now()?.rate).toEqual([{ line: 'traffic', text: '트래픽' }])
  })

  it('AC-34 포인터 이름표는 이름과 그 시각의 값이다. 지나지 않은 시각은 올 모양의 값이다', () => {
    const { history, pass } = setup(architecture)
    pass(90)
    const { axis } = overviewDataOf(architecture, history.readPoints(0, Infinity))
    const pointed = (at: number) => overviewPointerOf(architecture, history, axis, at / 300, { named: true })

    expect(pointed(80)).toMatchObject({ at: 80, rate: [{ line: 'traffic', text: '트래픽 초당 600' }], down: true })
    expect(pointed(270)).toEqual({ at: 270, rate: [{ line: 'upcoming', text: '올 모양 초당 150' }], response: null, down: false })
  })
})

describe('SPEC-014 요소 그래프가 그릴 값 — 고른 요소(SPEC-005)', () => {
  const server = compute('서버', HUNDRED)

  it.each([
    ['고른 것이 없으면', null],
    ['발생원이면', '사용자'],
    ['아키텍처에 없는 id 면', '지운 것'],
    ['SPEC-019 Route 53 이면', 'dns'],
  ])('AC-22 %s 그래프가 없다', (_case, id) => {
    const base = userAndServer()
    expect(pickedElementOf({ ...base, elements: [...base.elements, dns('dns')] }, id)).toBeNull()
  })

  it('AC-22 처리 한도가 있는 요소면 들어오는 양과 처리 한도의 점들이 있고, 눈금이 둘을 모두 담는다', () => {
    const picked = [elementPoint(1, { incoming: 50, capacity: 5000 }), elementPoint(2, { incoming: 9000, capacity: 5000 })]
    const data = elementDataOf(300, 2, server, picked)

    expect(data.picked).toMatchObject({ kind: 'load', incoming: [[1, 50], [2, 9000]], limit: [[1, 5000], [2, 5000]] })
    expect(data.picked.max).toBeGreaterThan(9000)
    expect(elementDataOf(300, 2, server, [elementPoint(1, { capacity: 20_000 })]).picked.max).toBeGreaterThan(20_000)
  })

  it('축은 전체와 같다: 지금의 시각에서 밀린다', () => {
    for (const now of [2, 300, 380]) expect(elementDataOf(300, now, server, []).axis).toEqual(overviewDataOf(userAndServer(), [point(now)]).axis)
  })

  it('AC-20 못 따라간 동안은 들어오는 양이 처리 한도를 넘은 구간뿐이다. 같거나 부동소수 오차만큼 넘은 것은 아니다', () => {
    const incoming = [100, 300, 300, 200, 200.00000000000003, 300, 300]
    const data = elementDataOf(300, 7, server, incoming.map((value, index) => elementPoint(index + 1, { incoming: value })))

    expect(data.picked).toMatchObject({ behind: [{ from: 2, to: 4 }, { from: 6, to: 7 }] })
  })

  it('AC-20 "자동 확장하는 API"의 API 서버는 1:00 에 뛰어 2:45 에 따라잡을 때까지 못 따라간다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const { history, pass } = setup(architecture)
    pass(300)

    expect(createElementReader(history)(architecture, elementOf(architecture, 'api')).picked).toMatchObject({ behind: [{ from: 60, to: 165 }] })
    expect(createElementReader(history)(architecture, elementOf(architecture, 'db')).picked).toMatchObject({ behind: [] })
  })

  it('처리 한도가 없는 요소면 들어오는 양만 있다', () => {
    const data = elementDataOf(300, 2, server, [elementPoint(1, { capacity: null }), elementPoint(2, { capacity: null })])

    expect(data.picked).toMatchObject({ kind: 'load', incoming: [[1, 100], [2, 100]], limit: [], behind: [] })
  })

  it('AC-22 큐면 쌓인 것이 있고 눈금이 그것을 담는다', () => {
    const data = elementDataOf(300, 2, queue('큐'), [elementPoint(1, { queue: 0 }), elementPoint(2, { queue: 50_000 })])

    expect(data.picked).toMatchObject({ kind: 'queue', waiting: [[1, 0], [2, 50_000]] })
    expect(data.picked.max).toBeGreaterThan(50_000)
  })
})

describe('SPEC-014 요소 그래프의 이름표', () => {
  // 사용자 1,000 → 문 → 서버(초당 100, 파드 1) → 큐, 사용자 → DB(한도 없음)
  const architecture: Architecture = {
    duration: 300,
    regions: seoulOnly(),
    elements: [source('사용자', 1000), loadBalancer('문', 5000), compute('서버', { ...HUNDRED, count: 1 }), queue('큐'), db('DB', { workTime: 0 })],
    connections: [connect('사용자', '문'), connect('문', '서버'), connect('서버', '큐'), connect('사용자', 'DB')],
  }

  // seconds 초까지 돌린 뒤 그 요소의 지금 이름표와, 마지막 점에 포인터를 올린 이름표
  function labelsOf(target: Architecture, id: string, seconds: number) {
    const { loop, history, pass } = setup(target)
    pass(seconds)
    const element = elementOf(target, id)
    const data = createElementReader(history)(target, element)
    return { now: elementNowOf(loop.getResult().time, data)?.rate, pointer: textsOf(elementPointerOf(history, data.axis, seconds / 300, element)) }
  }

  it('AC-34 지금 이름표는 그린 선의 이름만이다(값은 카드의 "지금"에 있다)', () => {
    const incoming = { line: 'incoming', text: '들어오는 양' }
    expect(labelsOf(architecture, '문', 2).now).toEqual([incoming, { line: 'limit', text: '처리 한도' }])
    expect(labelsOf(architecture, 'DB', 2).now).toEqual([incoming])
    expect(labelsOf(architecture, '큐', 2).now).toEqual([{ line: 'waiting', text: '쌓임' }])
  })

  it('AC-19 포인터의 첫 줄은 그 요소에 들어오는 양, 둘째 줄은 처리 한도이고 컴퓨트면 파드도 있다', () => {
    expect(labelsOf(architecture, '문', 2).pointer).toEqual(['들어오는 양 초당 1,000', '처리 한도 5,000'])
    expect(labelsOf(architecture, '서버', 2).pointer).toEqual(['들어오는 양 초당 1,000', '처리 한도 100 · 파드 1'])
    expect(labelsOf(architecture, 'DB', 2).pointer).toEqual(['들어오는 양 초당 1,000'])
  })

  it('AC-19 뜨는 중인 것이 있으면 파드가 "N+M" 이다', () => {
    // 1:00 에 뛰고 15초 뒤 첫 확인에서 넷을 만들어, 빈자리에 놓인 하나가 뜨기 시작한다
    expect(labelsOf(exampleById('autoscaleApi').architecture, 'api', 80).pointer).toEqual(['들어오는 양 초당 600', '처리 한도 300 · 파드 3+1', 'Pending 3'])
  })

  it('SPEC-008 AC-8 파드가 0개로 쉬는 중이면 "파드 0", 깨어나는 중이면 "파드 0+1" 이다', () => {
    const { architecture: idle } = exampleById('idleWorker')
    expect(labelsOf(idle, 'worker', 30).pointer).toEqual(['들어오는 양 초당 0', '처리 한도 0 · 파드 0'])
    expect(labelsOf(idle, 'worker', 100).pointer).toEqual(['들어오는 양 초당 0', '처리 한도 0 · 파드 0+1'])
  })

  it('AC-21 큐면 "쌓임 N" 이다', () => {
    // 초당 100 씩 10초
    expect(labelsOf(architecture, '큐', 10).pointer).toEqual(['쌓임 1,000'])
  })

  it('SPEC-006 AC-28 Lambda 는 "개수 N" 이다', () => {
    const { architecture: queued } = exampleById('asyncQueue')
    const worker = queued.elements.find((element) => element.product === 'lambda')
    expect(labelsOf(queued, worker?.id ?? '', 5).pointer?.[1]).toMatch(/^처리 한도 [\d,]+ · 개수 \d+$/)
  })

  it('SPEC-006 AC-28 AC-30 자리 없는 파드가 있는 동안만 셋째 줄에 "Pending N" 이 있다', () => {
    const { architecture: scaling } = exampleById('autoscaleApi')
    const { history, pass } = setup(scaling)
    pass(152)
    const api = elementOf(scaling, 'api')
    const { axis } = createElementReader(history)(scaling, api)
    const pointed = (at: number) => textsOf(elementPointerOf(history, axis, at / 300, api))

    expect(pointed(72)).toEqual(['들어오는 양 초당 600', '처리 한도 300 · 파드 3'])
    expect(pointed(120)).toEqual(['들어오는 양 초당 600', '처리 한도 400 · 파드 4', 'Pending 5'])
    expect(pointed(152)).toEqual(['들어오는 양 초당 600', '처리 한도 400 · 파드 4+5'])
  })

  it('아직 돌지 않았으면 지금 이름표가 없고, 지나지 않은 시각과 고른 요소가 아직 없던 시각의 포인터는 "—" 다', () => {
    const before = userAndServer(50)
    const { loop, history, pass } = setup(before)
    expect(elementNowOf(0, createElementReader(history)(before, elementOf(before, '서버')))).toBeNull()
    pass(10)
    const added: Architecture = { ...before, elements: [...before.elements, queue('큐')], connections: [...before.connections, connect('서버', '큐')] }
    loop.setArchitecture(added)
    history.setArchitecture(added)
    pass(10)
    const { axis } = overviewDataOf(added, history.readPoints(0, Infinity))
    const pointed = (seconds: number, id = '큐') => elementPointerOf(history, axis, seconds / 300, elementOf(added, id))

    expect(textsOf(pointed(5))).toEqual(['쌓임 —'])
    expect(textsOf(pointed(20))).toEqual([expect.stringMatching(/^쌓임 [\d,]+$/)])
    expect(pointed(270)).toMatchObject({ at: 270, response: null, down: false })
    expect(textsOf(pointed(270))).toEqual(['쌓임 —'])
    expect(textsOf(pointed(270, '서버'))).toEqual(['들어오는 양 —'])
  })

  it('AC-28 축이 밀린 뒤에는 초 사이에서도 지금 선이 축의 오른쪽 끝을 넘지 않는다', () => {
    const steady = userAndServer(50)
    const { loop, history, pass } = setup(steady)
    pass(320.4)
    const data = createElementReader(history)(steady, elementOf(steady, '서버'))

    expect(loop.getResult().time).toBeGreaterThan(320)
    expect(elementNowOf(loop.getResult().time, data)?.at).toBe(320)
  })
})

describe('SPEC-005 그래프가 그릴 값 — 포인터 값', () => {
  const { architecture } = exampleById('autoscaleApi')

  // 축은 0:00~5:00 이라 seconds ÷ 300 이 자리다
  function pointed(history: GraphHistory, seconds: number) {
    return overviewPointerOf(architecture, history, overviewDataOf(architecture, history.readPoints(0, Infinity)).axis, seconds / 300)
  }

  it('AC-25 지난 시각은 기록의 그 초 값이다(그때의 트래픽과 응답 시간과 무너짐)', () => {
    const { history, pass } = setup(architecture)
    pass(120)

    expect(pointed(history, 30.4)).toEqual({ at: 30, rate: [{ text: '초당 150' }], response: '응답 80ms', down: false })
    expect(pointed(history, 80)).toEqual({ at: 80, rate: [{ text: '초당 600' }], response: '응답 3.0초 · 오류 50%', down: true })
  })

  it('AC-25 지나지 않은 시각은 올 모양의 값만이다', () => {
    const { history, pass } = setup(architecture)
    pass(30)

    expect(pointed(history, 60)).toEqual({ at: 60, rate: [{ text: '초당 600' }], response: null, down: false })
    expect(pointed(history, 270)).toEqual({ at: 270, rate: [{ text: '초당 150' }], response: null, down: false })
  })

  it('첫 점보다 앞(0:00)이면 첫 점이고, 아직 돌지 않았으면 0:00 도 올 모양이다', () => {
    const { history, pass } = setup(architecture)
    expect(pointed(history, 0)).toMatchObject({ at: 0, rate: [{ text: '초당 150' }], response: null })

    pass(5)
    expect(pointed(history, 0)).toMatchObject({ at: 1, response: '응답 80ms' })
  })

  it('AC-28 축이 밀린 뒤에는 밀린 축의 시각이다', () => {
    const steady = userAndServer(50)
    const { history, pass } = setup(steady)
    pass(320)
    const { axis } = overviewDataOf(steady, history.readPoints(0, Infinity))

    expect(overviewPointerOf(steady, history, axis, 0.5).at).toBe(170)
    expect(overviewPointerOf(steady, history, axis, 1)).toMatchObject({ at: 320, rate: [{ text: '초당 50' }] })
  })
})

describe('SPEC-005 그래프가 그릴 값 — 다시 만드는 때', () => {
  function reading(architecture: Architecture) {
    const parts = setup(architecture)
    return { ...parts, read: createOverviewReader(parts.history), readElement: createElementReader(parts.history) }
  }

  it('새 점이 없고 올 모양이 그대로면 같은 객체다(걸음이 있어도, 요소를 옮겨도)', () => {
    const architecture = userAndServer(1000, 'spike')
    const { read, pass } = reading(architecture)
    pass(2)
    const before: OverviewData = read(architecture)
    pass(0.4)
    const moved = { ...architecture, elements: architecture.elements.map((element) => ({ ...element, x: element.x + 10 })) }

    expect(read(moved)).toBe(before)
  })

  it('SPEC-006 AC-29 고른 컴퓨트의 노드가 뜬 시각이 들어가고, 새 점이 없으면 같은 객체다. 다른 것을 고르면 없다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const { readElement, pass } = reading(architecture)
    const api = elementOf(architecture, 'api')
    pass(140)
    const before = readElement(architecture, api)
    expect(before.nodeUps).toEqual([{ at: 135, label: '노드 2', side: 'left' }])
    pass(0.4)
    expect(readElement(architecture, api)).toBe(before)

    expect(readElement(architecture, elementOf(architecture, 'db')).nodeUps).toEqual([])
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

  it('AC-22 고른 요소가 바뀌면 기록이 그대로여도 새 요소의 선을 처음 시각부터 만든다', () => {
    const { architecture } = exampleById('autoscaleApi')
    const { readElement, pass } = reading(architecture)
    pass(90)
    const api = readElement(architecture, elementOf(architecture, 'api'))
    const database = readElement(architecture, elementOf(architecture, 'db'))

    expect(api.picked).toMatchObject({ limit: expect.arrayContaining([[1, expect.closeTo(300)]]) })
    expect(database.picked).toMatchObject({ limit: expect.arrayContaining([[1, expect.closeTo(1600)]]) })
    expect(database.picked.kind === 'load' && database.picked.incoming).toHaveLength(90)
    // 이름을 바꾸는 것처럼 요소가 새 객체가 되어도 같은 요소면 그대로다
    expect(readElement(architecture, db('db'))).toBe(database)
  })

  it('AC-24 도는 중에 꼭대기를 바꿔도 고른 요소의 지난 선은 그대로다', () => {
    const before = userAndServer(1000)
    const { readElement, pass } = reading(before)
    pass(10)
    const server = elementOf(before, '서버')
    const { picked } = readElement(before, server)

    expect(readElement(userAndServer(2000), server).picked).toEqual(picked)
  })

  it('AC-26 처음부터를 누르면 지난 선이 비고 올 모양은 0 부터다', () => {
    const architecture = userAndServer(1000)
    const { loop, read, pass } = reading(architecture)
    pass(10)
    expect(read(architecture).traffic).toHaveLength(10)

    loop.reset()
    expect(read(architecture)).toMatchObject({ traffic: [], response: { lines: [], down: [] } })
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

describe('SPEC-006 그래프가 그릴 값 — 노드가 뜬 시각', () => {
  // 축은 0:00~5:00. 한 자리 번호의 글자는 약 50초만큼을 차지한다
  function labels(ups: ReadonlyArray<readonly [at: number, number: number]>, now = 290) {
    const nodeUps = ups.map(([at, number]): NodeUp => ({ at, number }))
    return elementDataOf(300, now, compute('서버'), [], nodeUps).nodeUps.map(({ at, label, side }) => [at, label, side])
  }

  it('AC-29 시각마다 "노드 N" 이고, 앞의 글자와 겹치는 것은 글자가 없다(선만). 그 뒤는 마지막에 적은 글자와 견준다', () => {
    expect(labels([[150, 2], [210, 3], [270, 4]])).toEqual([[150, '노드 2', 'left'], [210, '노드 3', 'left'], [270, '노드 4', 'left']])
    expect(labels([[60, 2], [60, 3], [85, 4], [112, 5]])).toEqual([[60, '노드 2', 'left'], [60, null, 'left'], [85, null, 'left'], [112, '노드 5', 'left']])
  })

  it('AC-29 축의 왼쪽 끝이라 오른쪽으로 넘어간 글자와도 견준다', () => {
    // 20 의 글자는 20~70 을 차지한다
    expect(labels([[20, 2], [125, 3]])).toEqual([[20, '노드 2', 'right'], [125, '노드 3', 'left']])
    expect(labels([[20, 2], [70, 3]])).toEqual([[20, '노드 2', 'right'], [70, null, 'left']])
  })

  it('축이 밀린 뒤에는 밀린 자리로 견준다', () => {
    // 5:50 까지 돌면 축이 0:50~5:50 이라 60 의 글자가 오른쪽으로 넘어가 112 의 글자와 겹친다
    expect(labels([[60, 2], [112, 3]])).toEqual([[60, '노드 2', 'left'], [112, '노드 3', 'left']])
    expect(labels([[60, 2], [112, 3]], 350)).toEqual([[60, '노드 2', 'right'], [112, null, 'left']])
  })
})

describe('SPEC-008 그래프가 그릴 값 — 앞 시험', () => {
  const server = compute('서버', HUNDRED)
  const line = (picked: SimElement, previous: ElementPoint[], now = 1) => elementDataOf(300, now, picked, [], [], previous)

  it('AC-23 고른 요소의 앞 시험 처리 한도가 선이 되고, 눈금이 앞 시험의 값도 담는다', () => {
    const data = line(server, [elementPoint(1, { capacity: 200 }), elementPoint(2, { capacity: 9000 })])

    expect(data.previous).toEqual([[1, 200], [2, 9000]])
    expect(data.picked.max).toBeGreaterThan(9000)
  })

  it('AC-23 큐면 앞 시험의 쌓인 것이고, 눈금이 그 값도 담는다', () => {
    const data = line(queue('큐'), [elementPoint(1, { queue: 50_000, capacity: null })])

    expect(data.previous).toEqual([[1, 50_000]])
    expect(data.picked.max).toBeGreaterThan(50_000)
  })

  it('AC-26 앞 시험에 없던 요소거나 한도가 없었으면 선이 없다', () => {
    expect(line(server, []).previous).toBeUndefined()
    expect(line(server, [elementPoint(1, { capacity: null })]).previous).toBeUndefined()
  })

  it('앞 시험이 더 길었으면 지금 축에 드는 데까지이고, 보이지 않는 값은 눈금을 키우지 않는다', () => {
    const longer = [elementPoint(1), elementPoint(300), elementPoint(301, { capacity: 90_000 })]
    const data = line(server, longer)

    expect(data.previous).toEqual([[1, 200], [300, 200]])
    expect(data.picked.max).toBeLessThan(90_000)
    // 축이 밀리면 왼쪽으로 나간 점도 뺀다
    expect(line(server, longer, 380).previous).toEqual([[300, 200], [301, 90_000]])
  })

  describe('앱처럼 두 번 돌리면', () => {
    // 사용자 → 서버(초당 100) → 큐, 사용자 → DB(한도 없음). "갑자기"라 꼭대기 동안(1:00~4:00) 서버가 못 따라간다
    function twice(peak: number, next: number) {
      const at = (rate: number): Architecture => ({
        duration: 300,
        regions: seoulOnly(),
        elements: [source('사용자', rate, 'spike'), server, queue('큐'), db('DB', { workTime: 0 })],
        connections: [connect('사용자', '서버'), connect('서버', '큐'), connect('사용자', 'DB')],
      })
      const parts = setup(at(peak))
      parts.pass(250)
      const first = createElementReader(parts.history)(at(peak), server)
      const architecture = at(next)
      parts.loop.setArchitecture(architecture)
      parts.history.setArchitecture(architecture)
      parts.loop.reset()
      const behindTime = (picked: SimElement, hasLimit = true) => behindTimeOf(architecture, parts.history, picked, hasLimit)
      return { ...parts, architecture, first, behindTime, read: createElementReader(parts.history) }
    }

    function lengthOf({ picked }: ElementData): number {
      return picked.kind === 'load' ? picked.behind.reduce((sum, { from, to }) => sum + to - from, 0) : 0
    }

    it('AC-23 앞 시험의 처리 한도가 그대로 겹치고, 새 점이 없으면 같은 객체다', () => {
      const { architecture, first, read, pass } = twice(300, 300)
      pass(2)
      const data = read(architecture, server)

      expect(data.previous).toEqual(first.picked.kind === 'load' && first.picked.limit)
      expect(read(architecture, server)).toBe(data)
    })

    it('처음부터를 누르기 전에 읽은 값이 남지 않는다', () => {
      const { architecture, loop, read, pass } = twice(300, 300)
      pass(20)
      expect(read(architecture, server).previous).toHaveLength(250)
      loop.reset()
      expect(read(architecture, server).previous).toHaveLength(20)
    })

    it('AC-24 못 따라간 동안의 길이 둘이 저마다의 그래프의 구간 길이와 같다', () => {
      const { architecture, first, behindTime, read, pass } = twice(300, 300)
      expect(lengthOf(first)).toBe(180)
      expect(behindTime(server)).toEqual({ now: 0, previous: 180 })

      pass(100)
      const now = lengthOf(read(architecture, server))
      expect(now).toBe(40)
      expect(behindTime(server)).toEqual({ now, previous: 180 })
    })

    it('AC-24 넘은 적이 없으면 0 이다', () => {
      const { behindTime, pass } = twice(300, 80)
      pass(100)
      expect(behindTime(server)).toEqual({ now: 0, previous: 180 })
    })

    it('AC-24 큐거나 처리 한도가 없으면 길이가 없다', () => {
      const { behindTime } = twice(300, 300)

      expect(behindTime(queue('큐'))).toBeNull()
      expect(behindTime(db('DB', { workTime: 0 }), false)).toBeNull()
    })

    it('AC-24 들어오는 연결이 모두 큐에서 오는 컴퓨트는 길이가 없고, 호출도 받거나 들어오는 연결이 없으면 있다', () => {
      const { architecture, history } = twice(300, 300)
      const worker = compute('워커')
      const behindTimeWith = (...from: string[]) =>
        behindTimeOf(
          {
            ...architecture,
            elements: [...architecture.elements, queue('다른 큐'), worker],
            connections: [...architecture.connections, connect('워커', 'DB'), ...from.map((id) => connect(id, '워커'))],
          },
          history,
          worker,
          true,
        )

      expect(behindTimeWith('큐')).toBeNull()
      expect(behindTimeWith('큐', '다른 큐')).toBeNull()
      expect(behindTimeWith('큐', '서버')).toEqual({ now: 0, previous: null })
      expect(behindTimeWith()).toEqual({ now: 0, previous: null })
    })

    it('AC-23 AC-26 지금 이름표의 "앞 시험"은 선이 있을 때만 있다', () => {
      const { architecture, loop, read, pass } = twice(300, 300)
      pass(2)
      const names = (picked: SimElement) => textsOf(elementNowOf(loop.getResult().time, read(architecture, picked)))

      expect(names(server)).toEqual(['들어오는 양', '처리 한도', '앞 시험'])
      expect(names(queue('큐'))).toEqual(['쌓임', '앞 시험'])
      expect(names(db('DB', { workTime: 0 }))).toEqual(['들어오는 양'])
      expect(names(compute('새 서버'))).toEqual(['들어오는 양'])
    })

    it('AC-27 포인터 값은 지금 시험의 값이고, 지나지 않은 시각에 앞 시험의 값이 나오지 않는다', () => {
      const { architecture, history, read, pass } = twice(300, 80)
      pass(100)
      const { axis } = read(architecture, server)
      const rateAt = (at: number) => textsOf(elementPointerOf(history, axis, at / 300, server))

      expect(rateAt(90)?.[0]).toBe('들어오는 양 초당 80')
      expect(rateAt(200)).toEqual(['들어오는 양 —'])
    })
  })
})

describe('SPEC-020 그래프가 그릴 값 — 장애', () => {
  const outageOf = (architecture: Architecture, at = 1) => overviewDataOf(architecture, points(1, at)).outage
  const span = (from: number, to: number) => ({ from, to })

  it('AC-14 구간과 세로선이 장애와 상태 확인의 값에서 바로 나온다: 1:00 ~ 끝, 판정 2:30, 다 넘어감 3:30', () => {
    expect(outageOf(regionOutage())).toEqual({
      spans: [span(60, Infinity)],
      marks: [
        { kind: 'judged', at: 150, checks: 3 },
        { kind: 'moved', at: 210 },
      ],
    })
  })

  it('AC-14 끝이 있는 장애는 다시 건강함과 다 돌아옴까지 선다. 시험의 끝 뒤의 것은 없다', () => {
    const kinds = (length: number) => outageOf(regionOutage('latency', { start: 0, length }))?.marks.map(({ kind, at }) => [kind, at])
    expect(kinds(150)).toEqual([['judged', 90], ['moved', 150], ['healthy', 240], ['returned', 300]])
    expect(kinds(160)).toEqual([['judged', 90], ['moved', 150], ['healthy', 250]])
  })

  it('AC-14 돌리기 전에는 구간만 있다', () => {
    expect(overviewDataOf(regionOutage(), []).outage).toEqual({ spans: [span(60, Infinity)], marks: [] })
  })

  it('AC-14 시험의 끝을 넘겨 도는 동안에는 축을 따라 세로선이 더 선다', () => {
    const architecture = regionOutage('latency', { start: 0, length: 200 }) // 다시 건강함 4:50, 다 돌아옴 5:50
    expect(outageOf(architecture, 300)?.marks.map(({ kind }) => kind)).not.toContain('returned')
    expect(outageOf(architecture, 360)?.marks).toContainEqual({ kind: 'returned', at: 350 })
  })

  it('장애가 없으면 그릴 것이 없고, Route 53 이 없는 리전의 장애에는 세로선이 없다', () => {
    expect(outageOf(routedRegions())).toBeUndefined()
    const base = twoRegions()
    expect(outageOf({ ...base, regions: base.regions.map((region) => ({ ...region, outage: { start: 10, length: 20 } })) })).toEqual({ spans: [span(10, 30), span(10, 30)], marks: [] })
  })

  it('AC-14 기록이 그대로여도 장애나 상태 확인의 값이 바뀌면 다시 만들고, 그대로면 앞의 객체다', () => {
    const { history } = setup(routedRegions())
    const read = createOverviewReader(history)
    expect(read(routedRegions()).outage).toBeUndefined()
    const architecture = regionOutage()
    const data = read(architecture)
    expect(data.outage?.spans).toEqual([span(60, Infinity)])
    expect(read({ ...architecture, elements: [...architecture.elements] })).toBe(data)
  })
})
