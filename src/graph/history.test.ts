// @vitest-environment node
// 그래프의 기록: 실제 계산 고리를 손으로 넘기는 프레임으로 돌려 점을 확인한다 (SPEC-005 "기록")
import { describe, expect, it } from 'vitest'
import { formatDuration, formatErrorRate } from '../display/format'
import { createSimLoop } from '../loop/simLoop'
import type { Architecture } from '../sim/architecture'
import { sourceRateAt } from '../sim/shape'
import { exampleById } from '../sim/examples'
import { PRODUCTS, seoulOnly } from '../sim/products'
import { readResult } from '../sim/step'
import { OLD_LIFECYCLE, clusterOf, compute, connect, db, HUNDRED, LARGE, ONE_SECOND, queue, run, source, withNodes } from '../sim/testing'
import { summaryOf } from '../summary/summarize'
import { baselineAt, regionOutage, twoRegions } from '../test/architectures'
import { manualFrames, manualVisibility } from '../test/frames'
import { createGraphHistory } from './history'
import { FIRST_REGION_ID } from '../sim/architecture'

const FRAME = 50 // 1배에서 한 걸음

// 사용자 → 서버(처리 한도 초당 100)
function userAndServer(user = source('사용자', 50)): Architecture {
  return { duration: 300, regions: seoulOnly(), elements: [user, compute('서버', HUNDRED)], connections: [connect('사용자', '서버')] }
}

function without(architecture: Architecture, id: string): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.filter((element) => element.id !== id),
    connections: architecture.connections.filter(({ from, to }) => from !== id && to !== id),
  }
}

function setup(architecture: Architecture, speed = 1) {
  const frames = manualFrames()
  const visibility = manualVisibility()
  const loop = createSimLoop(architecture, { frames, visibility, speed })
  const history = createGraphHistory(loop)
  loop.start()
  frames.advance(0) // 첫 프레임은 시각만 잡는다

  return {
    frames,
    visibility,
    loop,
    history,
    // 계산의 시각을 seconds 초 옮긴다. frame 은 한 프레임의 길이(ms)
    pass(seconds: number, frame = FRAME): void {
      const count = Math.round((seconds * 1000) / (frame * speed))
      for (let i = 0; i < count; i += 1) frames.advance(frame)
    },
    all: () => history.readPoints(0, Infinity),
    of: (id: string) => history.readElement(id, 0, Infinity),
    nodeUps: () => history.readNodeUps(FIRST_REGION_ID, 0, Infinity),
  }
}

function timesOf(points: ReadonlyArray<{ readonly at: number }>): number[] {
  return points.map(({ at }) => at)
}

// from 부터 to 까지의 정수
function seconds(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index)
}

describe('SPEC-005 그래프의 기록 — 점', () => {
  it('계산의 시각 1초마다 한 점이 들어가고, 점이 들어올 때만 알린다', () => {
    const { history, pass, all } = setup(userAndServer())
    let notified = 0
    history.subscribe(() => (notified += 1))

    pass(0.95)
    expect(all()).toEqual([])
    expect(notified).toBe(0)

    pass(0.05)
    expect(timesOf(all())).toEqual([1])

    pass(9)
    expect(timesOf(all())).toEqual(seconds(1, 10))
    expect(notified).toBe(10)
    expect(history.getRevision()).toBe(10)
  })

  it('SPEC-022 준비 전인 파드는 뜨는 중인 것과 함께 세고 Terminating 은 세지 않는다', () => {
    const autoscale = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 1, max: 4, interval: 5, startupTime: 3, readyTime: 30, terminationTime: 60 }
    const { pass, of, loop } = setup({ ...userAndServer(source('사용자', 500)), elements: [source('사용자', 500), compute('서버', { ...HUNDRED, autoscale })] })
    pass(12)
    const { count, starting, notReady } = loop.getResult().elements.get('서버') ?? expect.fail('서버')
    expect(notReady).toBeGreaterThan(0)
    expect(of('서버').at(-1)).toMatchObject({ count, starting: (starting ?? 0) + (notReady ?? 0) })
  })

  it('점의 값은 그 시각까지 걸은 결과의 값이다(들어오는 양·처리 한도·개수·뜨는 중·쌓인 것)', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(),
      elements: [
        source('사용자', 500),
        compute('서버', { ...HUNDRED, autoscale: { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 5, startupTime: 10 } }),
        queue('큐'),
        db('DB'),
      ],
      connections: [connect('사용자', '서버'), connect('서버', '큐'), connect('서버', 'DB')],
    }
    const { pass, of } = setup(architecture)

    pass(20)

    for (const at of [1, 7, 20]) {
      const result = readResult(run(architecture, at * ONE_SECOND))
      for (const { id } of architecture.elements) {
        const { incoming, capacity, count, starting, unplaced, queue: stored } = result.elements.get(id) ?? expect.fail(id)
        expect(of(id)[at - 1]).toEqual({ at, incoming, capacity, count, starting, unplaced, queue: stored })
      }
    }
    // 늘 0 인 값을 견준 것이 아니다: 뜨는 중인 것과 쌓인 것이 있던 때가 있다
    expect(of('서버').some(({ starting }) => (starting ?? 0) > 0)).toBe(true)
    expect(of('서버').some(({ incoming, capacity }) => capacity !== null && incoming > capacity)).toBe(true)
    expect(of('큐')[19].queue).toBeGreaterThan(0)
    expect(of('큐')[19]).toMatchObject({ capacity: null, count: null, starting: null })
  })

  it('AC-23 응답 시간·오류율·먼저 무너진 곳이 있는가가 위 줄 요약과 같다', () => {
    const { loop, pass, all } = setup(baselineAt(500))
    const downs = new Set<boolean>()

    for (let at = 1; at <= 60; at += 1) {
      if (at === 6) loop.setArchitecture(baselineAt(1500)) // 여기서부터 무너진다
      pass(1)
      const summary = summaryOf(loop.getArchitecture(), loop.getResult())
      const point = all()[at - 1]
      expect(formatDuration(point.responseTime ?? NaN)).toBe(summary.responseTime)
      expect(formatErrorRate(point.errorRate ?? NaN)).toBe(summary.errorRate)
      expect(point.down).toBe(summary.firstDown !== null)
      downs.add(point.down)
    }
    expect(all()[59]).toMatchObject({ at: 60, traffic: 1500, down: true })
    expect(downs).toEqual(new Set([false, true]))
  })

  it('트래픽은 이어진 발생원들의 그 시각의 양의 합이고, 이어지지 않은 발생원은 넣지 않는다', () => {
    const spike = source('갑자기', 400, 'spike')
    const flat = source('일정', 30)
    const { pass, all } = setup({
      duration: 300,
      regions: seoulOnly(),
      elements: [spike, flat, source('혼자', 1000), compute('서버', LARGE)],
      connections: [connect('갑자기', '서버'), connect('일정', '서버')],
    })

    pass(61)

    expect(all().map(({ traffic }) => traffic)).toEqual(
      seconds(1, 61).map((at) => (spike.kind === 'source' ? sourceRateAt(spike.settings, 300, at) : NaN) + 30),
    )
    expect(all().slice(58, 60).map(({ traffic }) => traffic)).toEqual([130, 430])
  })

  it('보내는 요청이 없으면 트래픽은 0 이고 응답 시간·오류율은 값이 없다(null)', () => {
    const { pass, all } = setup(userAndServer(source('사용자', 0)))

    pass(1)

    expect(all()).toEqual([{ at: 1, traffic: 0, responseTime: null, errorRate: null, down: false }])
  })
})

describe('SPEC-005 그래프의 기록 — 읽기와 길이', () => {
  it('시각 구간으로 읽는다(양 끝을 넣는다)', () => {
    const { history, pass } = setup(userAndServer())

    pass(10)

    expect(timesOf(history.readPoints(3, 6))).toEqual([3, 4, 5, 6])
    expect(timesOf(history.readElement('서버', 3, 6))).toEqual([3, 4, 5, 6])
    expect(history.readElement('없는 요소', 0, 10)).toEqual([])
  })

  it('AC-22 어느 요소든 처음 시각부터의 점을 돌려준다', () => {
    const architecture = baselineAt(500)
    const { pass, of } = setup(architecture)

    pass(5)

    for (const { id } of architecture.elements) expect(timesOf(of(id))).toEqual([1, 2, 3, 4, 5])
  })

  it.each([300, 600])('AC-28 시험 길이(%i초)만큼만 남고, 넘으면 오래된 점부터 버린다', (duration) => {
    const { pass, all, of } = setup({ ...userAndServer(), duration }, 10)

    pass(duration)
    expect(timesOf(all())).toEqual(seconds(1, duration))

    pass(20)
    expect(timesOf(all())).toEqual(seconds(21, duration + 20))
    expect(timesOf(of('서버'))).toEqual(seconds(21, duration + 20))
  })
})

describe('SPEC-005 그래프의 기록 — 도는 중에 바뀔 때', () => {
  it('AC-24 도는 중에 모양·꼭대기·설정을 바꿔도 지난 점은 그대로이고, 그 뒤의 점부터 새 값이다', () => {
    const { loop, history, pass, all, of } = setup(userAndServer())
    pass(5)
    const before = { all: all(), server: of('서버') }

    const changed: Architecture = {
      ...userAndServer(source('사용자', 400, 'spike')),
      elements: [source('사용자', 400, 'spike'), compute('서버', { ...HUNDRED, count: 3 })],
    }
    loop.setArchitecture(changed)
    history.setArchitecture(changed)
    pass(5)

    expect(all().slice(0, 5)).toEqual(before.all)
    expect(of('서버').slice(0, 5)).toEqual(before.server)
    expect(all().map(({ traffic }) => traffic)).toEqual([50, 50, 50, 50, 50, 100, 100, 100, 100, 100])
    expect(of('서버').map(({ count }) => count)).toEqual([1, 1, 1, 1, 1, 3, 3, 3, 3, 3])
  })

  it('AC-26 처음부터를 누르면 비우고 알리며, 다시 1초부터 쌓인다', () => {
    const { loop, history, pass, all, of } = setup(userAndServer())
    pass(5)
    const revision = history.getRevision()

    loop.reset()
    expect(all()).toEqual([])
    expect(of('서버')).toEqual([])
    expect(history.getRevision()).toBe(revision + 1)

    pass(2)
    expect(timesOf(all())).toEqual([1, 2])
    expect(timesOf(of('서버'))).toEqual([1, 2])
  })

  it('AC-26 멈춘 채 처음부터를 눌러도 비운다', () => {
    const { loop, pass, all } = setup(userAndServer())
    pass(5)

    loop.setRunning(false)
    loop.reset()

    expect(all()).toEqual([])
  })

  it('AC-27 지운 요소의 점은 사라지고, 되살아난 요소에 지운 동안의 점은 없다. 다른 점은 그대로다', () => {
    const architecture = userAndServer()
    const { loop, pass, all, of } = setup(architecture)
    pass(3)

    // 저장소에 따로 알리지 않아도 다음 걸음에서 고리의 아키텍처로 안다
    loop.setArchitecture(without(architecture, '서버'))
    pass(3)
    expect(of('서버')).toEqual([])

    loop.setArchitecture(architecture)
    pass(2)
    expect(timesOf(of('서버'))).toEqual([7, 8])
    expect(timesOf(of('사용자'))).toEqual(seconds(1, 8))
    expect(timesOf(all())).toEqual(seconds(1, 8))
  })

  it('AC-27 멈춘 동안 지웠다 되돌려도 지우기 전의 점은 돌아오지 않는다(setArchitecture)', () => {
    const architecture = userAndServer()
    const { loop, history, pass, of } = setup(architecture)
    pass(3)
    loop.setRunning(false)
    const revision = history.getRevision()

    for (const next of [without(architecture, '서버'), architecture]) {
      loop.setArchitecture(next)
      history.setArchitecture(next)
    }

    expect(of('서버')).toEqual([])
    expect(timesOf(of('사용자'))).toEqual([1, 2, 3])
    expect(history.getRevision()).toBe(revision + 1) // 버릴 때 한 번. 되살릴 때는 바뀐 점이 없다
  })

  it('AC-27 새 요소의 점은 놓은 시각부터다', () => {
    const architecture = userAndServer()
    const { loop, pass, of } = setup(architecture)
    pass(3)

    loop.setArchitecture({ ...architecture, elements: [...architecture.elements, db('DB')] })
    pass(2)

    expect(timesOf(of('DB'))).toEqual([4, 5])
  })
})

describe('SPEC-005 그래프의 기록 — 빈틈', () => {
  it('탭이 가려졌다 돌아와도 빈틈이 없다', () => {
    const { frames, visibility, pass, all } = setup(userAndServer())
    pass(3.5)

    visibility.set(true)
    frames.advance(60_000)
    visibility.set(false)
    frames.advance(0) // 돌아온 첫 프레임은 시각만 잡는다
    pass(3.5)

    expect(timesOf(all())).toEqual(seconds(1, 7))
  })

  it.each([
    ['초당 60프레임', 1000 / 60],
    ['초당 30프레임', 1000 / 30],
    ['걸음 상한에 걸리는 초당 10프레임', 100],
  ])('16배에서도 초마다 한 점이 빠지지 않는다(%s)', (_, frame) => {
    const { loop, frames, all } = setup(userAndServer(source('사용자', 400, 'spike')), 16)

    while (loop.getResult().time < 120) frames.advance(frame)

    expect(timesOf(all())).toEqual(seconds(1, 120))
    // 뛰는 시각(1:00)도 어긋나지 않는다
    expect(all().slice(58, 60).map(({ traffic }) => traffic)).toEqual([100, 400])
  })
})

describe('SPEC-006 그래프의 기록 — 자리 없는 파드와 노드가 뜬 시각', () => {
  // 1:00 에 뛰고 노드 2·3 이 2:15·2:30 에 뜬다
  const { architecture } = exampleById('autoscaleApi')
  const NODE_UPS = [{ at: 135, number: 2 }, { at: 150, number: 3 }]
  const EIGHT_X = 8

  it('AC-28 점마다 그때 자리 없는 파드의 수가 있고, 노드가 없는 요소는 null 이다', () => {
    const { pass, of } = setup(architecture, EIGHT_X)
    pass(150)

    expect([74, 75, 90, 135, 150].map((at) => of('api')[at - 1].unplaced)).toEqual([0, 3, 5, 1, 0])
    expect(of('db')[149].unplaced).toBeNull()
  })

  it('AC-29 노드가 뜬 시각이 번호와 함께 남고, 처음부터 있던 노드와 뜨는 중인 노드는 없다', () => {
    const { history, pass, nodeUps } = setup(architecture, EIGHT_X)
    pass(134)
    expect(nodeUps()).toEqual([])
    pass(1)
    expect(nodeUps()).toEqual(NODE_UPS.slice(0, 1))
    pass(155)
    expect(nodeUps()).toEqual(NODE_UPS)
    expect(history.readNodeUps(FIRST_REGION_ID, 136, 150)).toEqual(NODE_UPS.slice(1))
  })

  it.each([
    ['1배', 50, 1],
    ['16배, 걸음 상한에 걸리는 초당 10프레임', 100, 16],
  ])('AC-29 초 사이에 뜬 노드도 뜬 걸음의 시각이다(%s)', (_, frame, speed) => {
    const { loop, frames, nodeUps } = setup(withNodes(architecture, { startupTime: 12.35 }), speed)
    while (loop.getResult().time < 110) frames.advance(frame)

    // 1:15 와 1:30 에 띄운다
    expect(nodeUps()).toEqual([{ at: expect.closeTo(87.35), number: 2 }, { at: expect.closeTo(102.35), number: 3 }])
  })

  it('처음부터를 누르거나 시험 길이를 바꾸면 비고, 다시 돌면 다시 쌓인다', () => {
    const { loop, history, pass, nodeUps } = setup(architecture, EIGHT_X)
    pass(140)
    loop.reset()
    expect(nodeUps()).toEqual([])
    pass(140)
    expect(nodeUps()).toEqual(NODE_UPS.slice(0, 1))

    const longer: Architecture = { ...architecture, duration: 600 }
    loop.setArchitecture(longer)
    history.setArchitecture(longer)
    expect(nodeUps()).toEqual([])
  })

  it('시험 길이보다 오래된 것은 점처럼 버린다', () => {
    const { loop, pass, nodeUps } = setup(architecture, EIGHT_X)
    pass(300)
    loop.setRunning(true) // 끝 값으로 이어 간다
    pass(134)
    expect(nodeUps()).toEqual(NODE_UPS)
    pass(2)
    expect(nodeUps()).toEqual(NODE_UPS.slice(1))
  })

  it('AC-29 도는 중에 설정을 바꿔 처음 상태로 다시 맞춰도 지난 것은 남고, 그때 바로 생긴 노드는 없다', () => {
    const { loop, history, pass, nodeUps } = setup(architecture, EIGHT_X)
    pass(140)
    const doubled: Architecture = {
      ...architecture,
      elements: architecture.elements.map((element) => (element.kind === 'compute' ? { ...element, settings: { ...element.settings, count: 12 } } : element)),
    }
    loop.setArchitecture(doubled)
    history.setArchitecture(doubled)
    pass(5)

    // 뜨는 중이던 노드 3 은 그대로이고(SPEC-010), 모자란 만큼 노드 4 가 이미 뜬 것으로 생겼다
    expect(clusterOf(loop.getResult()).nodes.map(({ number, up }) => [number, up])).toEqual([[1, true], [2, true], [3, false], [4, true]])
    expect(nodeUps()).toEqual(NODE_UPS.slice(0, 1))
  })

  it('Deployment 가 모두 없어지면 클러스터도 없어져, 멈춘 동안 지웠다 되돌려도 돌아오지 않는다', () => {
    const { loop, history, pass, nodeUps } = setup(architecture, EIGHT_X)
    pass(160)
    loop.setRunning(false)
    for (const next of [without(architecture, 'api'), architecture]) {
      loop.setArchitecture(next)
      history.setArchitecture(next)
    }

    expect(nodeUps()).toEqual([])
  })

  it('SPEC-010 Deployment 가 남아 있으면 하나를 지워도 노드가 뜬 시각은 남는다(클러스터의 것이다)', () => {
    const second = compute('둘째', { count: 1 })
    const { loop, history, pass, nodeUps } = setup({ ...architecture, elements: [...architecture.elements, second] }, EIGHT_X)
    pass(160)
    const before = nodeUps()
    expect(before.length).toBeGreaterThan(0)
    loop.setRunning(false)
    loop.setArchitecture(architecture)
    history.setArchitecture(architecture)

    expect(nodeUps()).toEqual(before)
  })
})

describe('SPEC-008 그래프의 기록 — 앞 시험', () => {
  it('AC-23 10초 넘게 돌린 뒤 처음부터를 누르면 그때까지의 기록이 앞 시험이 되고, 다시 도는 동안 그대로다', () => {
    const { loop, history, pass, of } = setup(userAndServer())
    pass(12)
    expect(history.readPrevious('서버')).toEqual([])
    const first = of('서버')
    expect(first).toHaveLength(12)

    loop.reset()
    expect(history.readPrevious('서버')).toEqual(first)
    pass(5)
    expect(history.readPrevious('서버')).toEqual(first)
    expect(of('서버')).toHaveLength(5)
  })

  it('AC-25 10초가 안 되어 다시 시작하면 앞 시험이 바뀌지 않는다. 꼭 10초면 바뀐다', () => {
    const { loop, history, pass } = setup(userAndServer())
    pass(9.95)
    loop.reset()
    expect(history.readPrevious('서버')).toEqual([])

    pass(10)
    loop.reset()
    expect(history.readPrevious('서버')).toHaveLength(10)

    pass(9.95)
    loop.reset()
    loop.reset()
    expect(history.readPrevious('서버')).toHaveLength(10)
  })

  it('앞 시험은 하나만 둔다: 다시 넉넉히 돌리고 시작하면 바로 앞의 것으로 바뀐다', () => {
    const { loop, history, pass } = setup(userAndServer())
    for (const length of [15, 11]) {
      pass(length)
      loop.reset()
      expect(timesOf(history.readPrevious('서버'))).toEqual(seconds(1, length))
    }
  })

  it('시험 길이를 바꿔 처음부터 시작해도 그때까지의 기록이 앞 시험이 된다', () => {
    const architecture = userAndServer()
    const { loop, history, pass } = setup(architecture)
    pass(12)
    const longer: Architecture = { ...architecture, duration: 600 }
    loop.setArchitecture(longer)
    history.setArchitecture(longer)

    expect(history.readPrevious('서버')).toHaveLength(12)
  })

  it('AC-26 앞 시험에 없던 요소는 점이 없다. 앞 시험에 있던 요소는 지웠다 되살려도 남는다', () => {
    const architecture = userAndServer()
    const added: Architecture = { ...architecture, elements: [...architecture.elements, compute('새 서버', HUNDRED)] }
    const { loop, history, pass } = setup(architecture)
    pass(12)
    loop.reset()

    for (const next of [without(architecture, '서버'), added]) {
      loop.setArchitecture(next)
      history.setArchitecture(next)
      pass(1)
    }
    expect(history.readPrevious('새 서버')).toEqual([])
    expect(history.readPrevious('서버')).toHaveLength(12)
  })
})

describe('SPEC-020 장애로 실패한 요청의 수', () => {
  const withOutage = (base: Architecture, start: number): Architecture => ({ ...base, regions: base.regions.map((region) => (region.id === FIRST_REGION_ID ? { ...region, outage: { start, length: null } } : region)) })

  it('AC-16 장애 시작부터 다 넘어갈 때까지 그 리전으로 간 요청을 센다: 90초 동안 초당 300, 60초 동안 고르게 준다', () => {
    const { history, pass } = setup(regionOutage(), 8)
    pass(59)
    expect(history.readOutageFailures(FIRST_REGION_ID)).toBe(0)
    pass(181)
    const moved = history.readOutageFailures(FIRST_REGION_ID)
    expect(Math.abs(moved - 300 * (90 + 30))).toBeLessThan(400)
    expect(history.readOutageFailures('r1')).toBe(0)
    pass(30)
    expect(history.readOutageFailures(FIRST_REGION_ID)).toBe(moved)
  })

  it('AC-16 Route 53 없이 바로 가는 사용자도 세고, 다시 시도한 것은 한 요청이다', () => {
    const count = (retries: number): number => {
      const base = withOutage(twoRegions(), 10)
      const { history, pass } = setup({ ...base, connections: base.connections.map((connection) => (connection.id === 'c-korea' ? { ...connection, retries } : connection)) })
      pass(19)
      return history.readOutageFailures(FIRST_REGION_ID)
    }
    expect(count(0)).toBeCloseTo(3000)
    expect(count(2)).toBeCloseTo(3000)
  })

  it('AC-16 처음부터 다시 돌리면 0 부터 센다', () => {
    const { history, loop, pass } = setup(withOutage(twoRegions(), 5))
    pass(10)
    expect(history.readOutageFailures(FIRST_REGION_ID)).toBeGreaterThan(0)
    loop.reset()
    expect(history.readOutageFailures(FIRST_REGION_ID)).toBe(0)
  })
})

describe('SPEC-024 롤링 배포 — 기록', () => {
  // 파드 여덟, 하나가 초당 약 133(처리 한도 1,066). 배포는 10초에 시작한다
  const service = (requests: number, start = 10): Architecture => ({
    duration: 120,
    regions: seoulOnly(),
    elements: [source('사용자', requests), compute('서버', { count: 8, rollout: { enabled: true, start, maxSurge: 25, maxUnavailable: 25 } })],
    connections: [connect('사용자', '서버')],
  })
  const finished = ({ loop }: ReturnType<typeof setup>) => {
    const rollout = loop.getResult().elements.get('서버')?.rollout
    if (rollout?.state !== 'finished') throw new Error('배포가 끝나지 않았다')
    return rollout
  }

  it('AC-17 진행 중에는 시작부터 마지막 점까지, 끝나면 끝난 시각까지다', () => {
    const run = setup(service(100))
    run.pass(9.5)
    expect(run.history.readRollouts('서버')).toEqual([])
    run.pass(5.5)
    expect(run.history.readRollouts('서버')).toEqual([{ from: 10, to: 15, failed: 0 }])
    run.pass(100)
    expect(run.history.readRollouts('서버')).toEqual([{ from: 10, to: finished(run).finishedAt, failed: 0 }])
  })

  it('AC-16 배포 동안 거절되거나 타임아웃된 것만 센다: 시작 전과 끝난 뒤의 실패는 들지 않는다', () => {
    const run = setup(service(3000)) // 내내 넘친다
    let lost = 0
    for (let second = 1; second <= 125; second += 1) {
      run.pass(1)
      const element = run.loop.getResult().elements.get('서버')
      if (element?.rollout?.state === 'running' && second > 10) lost += element.rejected + element.timedOut
      if (second === 10) expect(run.history.readRollouts('서버').at(-1)?.failed ?? 0).toBe(0)
    }
    const { startedAt, finishedAt } = finished(run)
    const [record] = run.history.readRollouts('서버')
    expect(record).toMatchObject({ from: startedAt, to: finishedAt })
    expect(record.failed).toBeGreaterThan(10_000)
    expect(Math.abs(record.failed - lost)).toBeLessThan(3000) // 끝난 초의 나머지뿐이다
    run.pass(5)
    expect(run.history.readRollouts('서버')).toEqual([record])
  })

  it('AC-16 다음 배포는 0 부터 세고 앞의 구간은 남는다. 처음부터 다시 돌리면 모두 없다', () => {
    const run = setup(service(3000, 1))
    run.pass(110)
    run.loop.startRollout('서버')
    run.pass(2)
    const [first, second] = run.history.readRollouts('서버')
    expect(first.failed).toBeGreaterThan(second.failed)
    expect(second.from).toBeCloseTo(110.05)
    run.loop.reset()
    expect(run.history.readRollouts('서버')).toEqual([])
  })

  it('AC-16 시험 길이보다 오래 돌아도 마지막 배포의 것은 남는다', () => {
    const run = setup(service(100, 1))
    run.pass(300)
    expect(run.history.readRollouts('서버')).toHaveLength(1)
  })

  it('요소를 지우면 그 배포의 기록도 없다', () => {
    const run = setup(service(100, 1))
    run.pass(5)
    run.history.setArchitecture(without(service(100, 1), '서버'))
    expect(run.history.readRollouts('서버')).toEqual([])
  })
})
