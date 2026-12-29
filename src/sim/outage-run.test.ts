// @vitest-environment node
// SPEC-020 리전 장애: 장애 동안 멈춘 리전, 상태 확인이 판정한 뒤 넘어가고 돌아오는 몫, 넘어온 뒤의 남은 리전.
// 시각의 함수만 보는 것(판정의 때, 옮겨 간 비율)은 failover.test.ts, 몫의 규칙은 routes.test.ts
import { describe, expect, it } from 'vitest'
import { isInRegion, type Architecture, type AutoscaleSettings, type Connection, type Region, type RoutingPolicy, type SimElement, type UserLocation } from './architecture'
import { DEFAULT_HEALTH_CHECK, type HealthCheck, type Outage } from './failover'
import { PRODUCTS } from './products'
import { createState, readResult, step, STEP_SECONDS, withoutRemoved, type SimResult, type SimState } from './step'
import { OLD_LIFECYCLE, clusterOf, clusterWith, compute, connect, db, dns, elementOf, flowOf, HUNDRED, inRegion, ONE_SECOND, queue, run, source } from './testing'

const [SEOUL, VIRGINIA, TOKYO] = ['seoul', 'virginia', 'tokyo']
const TWO_MINUTES: Outage = { start: 60, length: 120 }
const UNTIL_END: Outage = { start: 60, length: null }

const region = (id: string, code: Region['code'], outage?: Outage): Region => ({ id, code, cluster: clusterWith({ max: 100 }), ...(outage && { outage }) })

function user(id: string, location: UserLocation, requestsPerSecond: number): SimElement {
  const element = source(id, requestsPerSecond)
  if (element.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...element, settings: { ...element.settings, location } }
}

type Setup = {
  readonly policy?: RoutingPolicy
  readonly check?: Partial<HealthCheck>
  readonly seoul?: Outage
  readonly virginia?: Outage
  readonly users?: readonly SimElement[]
  readonly targets?: readonly SimElement[]
  readonly front?: Partial<Connection>
  readonly b?: Partial<Connection>
}

// 한국 초당 30, 미국 동부 초당 20 → Route 53 → 서울의 a, 버지니아의 b(처리 한도 초당 100)
function service({
  policy = 'latency',
  check,
  seoul,
  virginia,
  users = [user('korea', 'korea', 30), user('us', 'usEast', 20)],
  targets = [inRegion(SEOUL, compute('a', HUNDRED)), inRegion(VIRGINIA, compute('b', HUNDRED))],
  front,
  b,
}: Setup = {}): Architecture {
  return {
    duration: 300,
    regions: [region(SEOUL, 'ap-northeast-2', seoul), region(VIRGINIA, 'us-east-1', virginia)],
    elements: [...users, dns('dns', { policy, healthCheck: { ...DEFAULT_HEALTH_CHECK, ...check } }), ...targets],
    connections: [...users.map(({ id }) => connect(id, 'dns', front)), connect('dns', 'a'), connect('dns', 'b', b)],
  }
}

// 0초부터 끝까지 정한 시각(초)마다의 결과
function resultsAt(architecture: Architecture, times: readonly number[]): SimResult[] {
  let state = createState(architecture)
  return times.map((time) => {
    state = run(architecture, Math.round(time * ONE_SECOND) - state.steps, state)
    return readResult(state)
  })
}
const resultAt = (architecture: Architecture, time: number) => resultsAt(architecture, [time])[0]
const ratioOf = (result: SimResult, id: string, to: string) => result.routes.find(({ source, region }) => source === id && region === to)?.ratio
const errorOf = (result: SimResult, id: string) => result.sources.get(id)?.errorRate

describe('SPEC-020 리전 장애 — 장애 동안', () => {
  it('AC-2 시작하는 걸음부터 끝나는 걸음 앞까지, 그 리전으로 가는 사용자의 호출이 모두 바로 실패한다', () => {
    const [before, started, last, ended] = resultsAt(service({ seoul: TWO_MINUTES, check: { enabled: false } }), [60 - STEP_SECONDS, 60, 180 - STEP_SECONDS, 180])
    expect([before, started, last, ended].map((result) => errorOf(result, 'korea'))).toEqual([0, 1, 1, 0])
    expect([before, started, last, ended].map((result) => errorOf(result, 'us'))).toEqual([0, 0, 0, 0])
    // 바로 실패하므로 기다리는 시간은 지연뿐이다(같은 곳이라 0)
    expect(started.sources.get('korea')?.responseTime).toBe(0)
    // 요청은 그대로 간다. 재시도가 있으면 그만큼 더 간다
    expect(flowOf(started, 'dns-a')).toBeCloseTo(30, 9)
    expect(flowOf(resultAt(service({ seoul: TWO_MINUTES, front: { retries: 2 } }), 60), 'dns-a')).toBeCloseTo(90, 9)
  })

  it('AC-2 멈춘 요소의 결과: 온 것은 모두 실패하고, 나가는 것과 사용률이 0 이며, 대기열은 그대로다', () => {
    const targets = [inRegion(SEOUL, compute('a', HUNDRED)), inRegion(SEOUL, db('db')), inRegion(VIRGINIA, compute('b', HUNDRED))]
    const split = service({ seoul: TWO_MINUTES, users: [user('korea', 'korea', 300)], targets })
    const architecture = { ...split, connections: [...split.connections, connect('a', 'db')] }
    const [before, during] = resultsAt(architecture, [60 - STEP_SECONDS, 100])
    expect(elementOf(before, 'a').queue).toBeGreaterThan(0)
    expect(elementOf(during, 'a')).toMatchObject({ incoming: 300, outgoing: 0, rejected: 0, timedOut: 0, utilization: 0, failureRate: 1, responseTime: 0, queue: elementOf(before, 'a').queue })
    expect(elementOf(during, 'db')).toMatchObject({ incoming: 0, outgoing: 0, utilization: 0 })
    expect(flowOf(during, 'a-db')).toBe(0)
  })

  it('AC-2 다른 리전의 요소가 부르는 것도 실패하고, 부르는 쪽은 멈추지 않는다', () => {
    const targets = [inRegion(SEOUL, compute('a', HUNDRED)), inRegion(SEOUL, db('db')), inRegion(VIRGINIA, compute('b', HUNDRED))]
    const split = service({ seoul: TWO_MINUTES, targets })
    const [before, during] = resultsAt({ ...split, connections: [...split.connections, connect('b', 'db')] }, [59, 61])
    expect(errorOf(before, 'us')).toBe(0)
    expect(errorOf(during, 'us')).toBe(1)
    expect(elementOf(during, 'b')).toMatchObject({ outgoing: 20, failureRate: 1, rejected: 0, timedOut: 0, status: 'ok' })
    // 바로 실패해도 오가는 지연은 든다
    expect(elementOf(during, 'b').serviceTime).toBeCloseTo(0.1 + 0.177, 9)
  })

  it('AC-2 멈춘 큐에는 넣지도 꺼내지도 못한다: 넣는 것은 실패하고 쌓인 것은 그대로다', () => {
    const targets = [inRegion(SEOUL, compute('a', HUNDRED)), inRegion(SEOUL, queue('jobs')), inRegion(VIRGINIA, compute('b', HUNDRED)), inRegion(VIRGINIA, compute('worker', { count: 1, concurrency: 1, workTime: 0.1 }))]
    const split = service({ seoul: TWO_MINUTES, targets, check: { enabled: false } })
    const architecture = { ...split, connections: [...split.connections, connect('b', 'jobs'), connect('jobs', 'worker')] }
    const [before, during, resumed, next] = resultsAt(architecture, [60 - STEP_SECONDS, 179, 180, 180 + STEP_SECONDS])
    const stored = before.queues.get('jobs')?.stored ?? 0
    expect(stored).toBeGreaterThan(100) // 20 을 넣고 10 을 꺼낸다
    expect(during.queues.get('jobs')).toMatchObject({ stored, outgoing: 0, growth: 0 })
    expect(elementOf(during, 'worker').incoming).toBe(0)
    expect(errorOf(during, 'us')).toBe(1)
    expect(resumed.queues.get('jobs')?.stored).toBeCloseTo(stored + 10 * STEP_SECONDS, 6)
    expect(errorOf(next, 'us')).toBe(0) // 건너서 부르는 사용자는 늘 한 걸음 늦게 본다
  })

  it('AC-2 대기열 · 파드 · 노드 · 자동 확장의 시계가 멈췄다가 그 자리에서 다시 돈다: 끝난 뒤가 장애 없이 이어 돈 것과 같다', () => {
    const autoscale: AutoscaleSettings | null = PRODUCTS.eks.settings.autoscale && { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 30, scaleDownWait: 20 }
    // 처음부터 넘쳐 파드와 노드가 늘어나는 중에 멈춘다(노드 하나에 파드 넷, 노드가 뜨는 데 60초)
    const targets = [inRegion(SEOUL, compute('a', { ...HUNDRED, autoscale })), inRegion(VIRGINIA, compute('b', HUNDRED))]
    const setup: Setup = { users: [user('korea', 'korea', 900)], targets, check: { enabled: false } }
    const [calm, struck] = [service(setup), service({ ...setup, seoul: { start: 40, length: 70 } })]
    const seconds = Array.from({ length: 160 }, (_, index) => index + 1)
    const calmResults = resultsAt(calm, seconds)
    const at = (time: number) => clusterOf(calmResults[time - 1], SEOUL)
    expect(at(39).nodes.some(({ up }) => !up)).toBe(true) // 노드가 뜨는 중에 멈춘다
    expect(at(160).nodes.length).toBeGreaterThan(at(39).nodes.length)

    const struckResults = resultsAt(struck, seconds.map((time) => time + 70))
    const during = resultAt(struck, 100)
    expect(elementOf(during, 'a').count).toBe(elementOf(resultAt(calm, 40 - STEP_SECONDS), 'a').count)
    for (const time of seconds.filter((each) => each >= 40)) {
      const [was, is] = [calmResults[time - 1], struckResults[time - 1]]
      expect(elementOf(is, 'a'), `${time}초`).toEqual({ ...elementOf(was, 'a'), downAt: expect.toBeOneOf([null, expect.any(Number)]) })
      const [wasCluster, isCluster] = [clusterOf(was, SEOUL), clusterOf(is, SEOUL)]
      expect(isCluster.pending).toEqual(wasCluster.pending)
      expect(isCluster.nodes.map(({ number, up, pods }) => ({ number, up, pods }))).toEqual(wasCluster.nodes.map(({ number, up, pods }) => ({ number, up, pods })))
    }
  })

  it('AC-2 장애 동안 뜨는 중이던 노드가 뜨는 시각은 장애의 길이만큼 밀리고, 끝까지인 장애면 오지 않는다', () => {
    const autoscale: AutoscaleSettings | null = PRODUCTS.eks.settings.autoscale && { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 30 }
    const targets = [inRegion(SEOUL, compute('a', { ...HUNDRED, autoscale })), inRegion(VIRGINIA, compute('b', HUNDRED))]
    const upsOf = (seoul?: Outage) => {
      const result = resultAt(service({ users: [user('korea', 'korea', 900)], targets, seoul }), 39)
      return clusterOf(result, SEOUL).nodes.filter(({ up }) => !up).map(({ upAt }) => upAt)
    }
    const calm = upsOf()
    expect(calm.length).toBeGreaterThan(0)
    expect(upsOf({ start: 40, length: 70 })).toEqual(calm.map((at) => expect.closeTo(at + 70, 9)))
    expect(upsOf({ start: 40, length: null })).toEqual(calm.map(() => Infinity))
    // 멈추기 전에 뜨는 노드는 그대로다
    expect(upsOf({ start: 250, length: 10 })).toEqual(calm)
  })

  it('AC-2 0초에 시작하는 장애도 처음 상태에서 멈춰 있다가 돈다', () => {
    const architecture = service({ seoul: { start: 0, length: 10 } })
    const [first, during, ended] = resultsAt(architecture, [0, 5, 10])
    expect([...first.outages]).toEqual([SEOUL])
    expect(errorOf(during, 'korea')).toBe(1)
    expect(errorOf(ended, 'korea')).toBe(0)
    expect(elementOf(ended, 'a').outgoing).toBe(30)
  })

  it('장애 동안 놓은 요소는 처음 상태로 멈춰 있고, 지운 요소는 빠진다', () => {
    const architecture = service({ seoul: TWO_MINUTES })
    const during = run(architecture, 100 * ONE_SECOND)
    const added = { ...architecture, elements: [...architecture.elements, inRegion(SEOUL, compute('new', HUNDRED))], connections: [...architecture.connections, connect('a', 'new')] }
    const state = run(added, 80 * ONE_SECOND - 1, during)
    expect(elementOf(readResult(state), 'new')).toMatchObject({ count: 1, incoming: 0, status: 'ok' })
    expect(elementOf(readResult(run(added, ONE_SECOND * 100, state)), 'new').outgoing).toBeGreaterThan(0)

    const removed = { ...architecture, elements: architecture.elements.filter(({ id }) => id !== 'a'), connections: architecture.connections.filter(({ to }) => to !== 'a') }
    const left = readResult(withoutRemoved(removed, during))
    expect(left.elements.has('a')).toBe(false)
    expect(left.health.get('dns')?.size).toBe(1)
  })
})

describe('SPEC-020 리전 장애 — 상태', () => {
  // 서울은 처음부터 넘쳐 무너진다
  const crowded = (setup: Setup = {}) => service({ users: [user('korea', 'korea', 500), user('us', 'usEast', 20)], check: { enabled: false }, ...setup })

  it('AC-3 장애가 걸린 리전의 요소는 무너짐도 아슬아슬도 아니고 "먼저 무너진 곳"에 들지 않는다', () => {
    const [started, later] = resultsAt(service({ seoul: UNTIL_END, check: { enabled: false } }), [60, 299])
    for (const result of [started, later]) {
      expect(elementOf(result, 'a')).toMatchObject({ status: 'ok', downAt: null, downRole: null })
      expect(result.firstDown).toBeNull()
    }
  })

  it('AC-3 장애 전에 무너져 있던 요소는 장애 동안 무너짐이 풀리고, 끝난 뒤 다시 넘치면 그때 새로 무너진다', () => {
    const [before, during, after] = resultsAt(crowded({ seoul: TWO_MINUTES }), [59, 61, 181])
    expect(before.firstDown).toBe('a')
    expect(during.firstDown).toBeNull()
    expect(elementOf(during, 'a').status).toBe('ok')
    expect(after.firstDown).toBe('a')
    expect(elementOf(after, 'a').downAt).toBeGreaterThanOrEqual(180)
  })

  it('AC-3 넘어온 것을 받지 못한 남은 리전의 요소는 무너짐이고 "먼저 무너진 곳"이다', () => {
    const result = resultAt(crowded({ seoul: UNTIL_END, check: {} }), 299)
    expect(elementOf(result, 'b').status).toBe('down')
    expect(result.firstDown).toBe('b')
  })
})

describe('SPEC-020 리전 장애 — 판정과 넘어가기', () => {
  it('AC-4 결과의 건강함: 기본값이면 90초 뒤, 간격 10초면 30초 뒤에 건강하지 않음이고 그 앞은 확인 중이다', () => {
    const healthsAt = (check: Partial<HealthCheck>, times: readonly number[]) => resultsAt(service({ seoul: UNTIL_END, check }), times).map(({ health }) => health.get('dns')?.get(SEOUL))
    expect(healthsAt({}, [59, 60, 125, 149, 150])).toEqual([{ kind: 'healthy' }, { kind: 'checking', failures: 0 }, { kind: 'checking', failures: 2 }, { kind: 'checking', failures: 2 }, { kind: 'unhealthy' }])
    expect(healthsAt({ interval: 10 }, [89, 90])).toEqual([{ kind: 'checking', failures: 2 }, { kind: 'unhealthy' }])
    const { health, outages } = resultAt(service({ seoul: UNTIL_END }), 150)
    expect(health.get('dns')?.get(VIRGINIA)).toEqual({ kind: 'healthy' })
    expect([...outages]).toEqual([SEOUL])
  })

  it('AC-5 판정 전에는 죽은 리전의 몫이 모두 실패하고, 판정부터 60초 동안 고르게 줄어 0 이 된다. 남은 몫만 실패한다', () => {
    const results = resultsAt(service({ seoul: UNTIL_END }), [59, 149, 150, 165, 180, 210, 299])
    const shares = [1, 1, 1, 0.75, 0.5, 0, 0]
    for (const [index, result] of results.entries()) {
      expect(ratioOf(result, 'korea', SEOUL), `${result.time}`).toBeCloseTo(shares[index], 9)
      expect(ratioOf(result, 'korea', VIRGINIA), `${result.time}`).toBeCloseTo(1 - shares[index], 9)
      expect(errorOf(result, 'korea'), `${result.time}`).toBeCloseTo(index === 0 ? 0 : shares[index], 9)
      expect(ratioOf(result, 'us', VIRGINIA)).toBe(1)
    }
    expect(elementOf(results[4], 'b').incoming).toBeCloseTo(20 + 15, 9)
  })

  it('AC-6 옮겨 가는 곳은 정책이 정한다: 지연이 다음으로 낮은 곳, 가중치의 비율, 첫 예비', () => {
    const three = (policy: RoutingPolicy, weights: readonly [number, number, number] = [100, 100, 100]): Architecture => {
      const split = service({ policy, seoul: UNTIL_END })
      const [a, b, c] = weights
      return {
        ...split,
        regions: [...split.regions, region(TOKYO, 'ap-northeast-1')],
        elements: [...split.elements, inRegion(TOKYO, compute('c', HUNDRED))],
        connections: [connect('korea', 'dns'), connect('us', 'dns'), connect('dns', 'a', { weight: a, primary: true }), connect('dns', 'b', { weight: b }), connect('dns', 'c', { weight: c })],
      }
    }
    const sharesOf = (architecture: Architecture) => [SEOUL, VIRGINIA, TOKYO].map((id) => ratioOf(resultAt(architecture, 220), 'korea', id))
    expect(sharesOf(three('latency'))).toEqual([0, 0, 1])
    expect(sharesOf(three('weighted', [50, 30, 10]))).toEqual([0, expect.closeTo(0.75, 9), expect.closeTo(0.25, 9)])
    expect(sharesOf(three('weighted', [50, 0, 0]))).toEqual([0, 0.5, 0.5])
    expect(sharesOf(three('failover'))).toEqual([0, 1, 0])
  })

  it('AC-6 장애 조치에서 예비의 장애는 평소에 영향이 없다', () => {
    const result = resultAt(service({ policy: 'failover', virginia: UNTIL_END }), 220)
    expect([ratioOf(result, 'korea', SEOUL), errorOf(result, 'korea'), errorOf(result, 'us')]).toEqual([1, 0, 0])
  })

  it('AC-7 모두 건강하지 않으면 지연 기반과 가중치는 평소대로, 장애 조치는 주로 보낸다. 가서 실패한다', () => {
    const both = { seoul: UNTIL_END, virginia: UNTIL_END }
    const shares = (setup: Setup) => {
      const result = resultAt(service({ ...both, ...setup }), 220)
      expect([errorOf(result, 'korea'), errorOf(result, 'us')]).toEqual([1, 1])
      return ['korea', 'us'].map((id) => ratioOf(result, id, SEOUL))
    }
    expect(shares({ policy: 'latency' })).toEqual([1, 0])
    expect(shares({ policy: 'weighted' })).toEqual([0.5, 0.5])
    expect(shares({ policy: 'failover', b: { primary: true } })).toEqual([0, 0])
  })

  it('AC-7 AC-8 장애가 이어지면, 돌아온 리전은 아직 몫이 다 오지 않았어도 건강한 리전으로 친다', () => {
    // 서울은 270 에 다시 건강해져 330 까지 돌아오고, 버지니아는 200 에 죽어 290 에 판정된다
    const architecture = service({ seoul: TWO_MINUTES, virginia: { start: 200, length: null } })
    const [both, returning, back] = resultsAt(architecture, [265, 310, 351])
    expect(ratioOf(both, 'korea', SEOUL)).toBe(0) // 버지니아는 아직 확인 중이다
    // 미국 동부의 몫은 판정부터 고르게 서울로 온다
    expect(ratioOf(returning, 'us', SEOUL)).toBeCloseTo(20 / 60, 9)
    expect(ratioOf(back, 'us', SEOUL)).toBe(1)
    expect(ratioOf(back, 'korea', SEOUL)).toBe(1)
  })

  it('AC-8 장애가 끝나고 90초 뒤에 다시 건강함이고, 60초 동안 고르게 돌아온다. 그동안 버지니아가 받아 실패하지 않는다', () => {
    const results = resultsAt(service({ seoul: TWO_MINUTES }), [210, 269, 270, 285, 300, 330])
    expect(results.map((result) => result.health.get('dns')?.get(SEOUL)?.kind)).toEqual(['unhealthy', 'unhealthy', 'healthy', 'healthy', 'healthy', 'healthy'])
    const shares = [0, 0, 0, 0.25, 0.5, 1]
    for (const [index, result] of results.entries()) {
      expect(ratioOf(result, 'korea', SEOUL), `${result.time}`).toBeCloseTo(shares[index], 9)
      expect(errorOf(result, 'korea')).toBe(0)
    }
  })

  it('AC-9 상태 확인이 꺼져 있거나 사용자가 리전에 바로 이어져 있으면 넘어가지 않고 장애 내내 실패한다', () => {
    const off = service({ seoul: UNTIL_END, check: { enabled: false } })
    const direct: Architecture = { ...off, connections: [connect('korea', 'a'), connect('us', 'b')] }
    for (const architecture of [off, direct]) {
      const result = resultAt(architecture, 299)
      expect([errorOf(result, 'korea'), errorOf(result, 'us')]).toEqual([1, 0])
      expect(elementOf(result, 'b').incoming).toBeCloseTo(20, 9)
    }
    expect(resultAt(off, 299).health.get('dns')?.get(SEOUL)).toEqual({ kind: 'healthy' })
  })

  it('AC-10 넘어온 사용자의 응답 시간에는 새 리전과의 지연이 더해진다', () => {
    const [before, after] = resultsAt(service({ seoul: UNTIL_END }), [59, 211])
    expect(before.sources.get('korea')?.responseTime).toBeCloseTo(0.1, 9)
    expect(after.sources.get('korea')?.responseTime).toBeCloseTo(0.1 + 0.177, 9)
    expect(after.sources.get('us')?.responseTime).toBeCloseTo(0.1, 9)
  })

  it('AC-10 남은 리전의 한도와 자동 확장이 넘어온 양으로 계산된다', () => {
    const users = [user('korea', 'korea', 120), user('us', 'usEast', 50)]
    const fixed = resultAt(service({ users, seoul: UNTIL_END }), 220)
    expect(elementOf(fixed, 'b')).toMatchObject({ outgoing: expect.closeTo(100, 6), status: 'down' })
    expect(errorOf(fixed, 'us')).toBeGreaterThan(0)

    const autoscale = PRODUCTS.eks.settings.autoscale && { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1 }
    const targets = [inRegion(SEOUL, compute('a', { ...HUNDRED, count: 2 })), inRegion(VIRGINIA, compute('b', { ...HUNDRED, autoscale }))]
    const [before, after] = resultsAt(service({ users, targets, seoul: UNTIL_END }), [149, 299])
    expect(elementOf(before, 'b').count).toBe(1)
    expect(elementOf(after, 'b').count).toBeGreaterThan(1)
    expect(errorOf(after, 'us')).toBe(0)
  })

  it('AC-11 간격 × 임계값보다 짧은 장애는 넘어가지 않고 그동안의 요청만 실패한다', () => {
    const results = resultsAt(service({ seoul: { start: 60, length: 89 } }), [100, 149, 200])
    expect(results.map((result) => ratioOf(result, 'korea', SEOUL))).toEqual([1, 1, 1])
    expect(results.map((result) => errorOf(result, 'korea'))).toEqual([1, 0, 0])
  })

  it('장애를 걸지 않은 문서의 결과는 상태 확인의 값과 상관없이 같다', () => {
    const plain = resultAt(service(), 200)
    const other = resultAt(service({ check: { enabled: false, interval: 10, threshold: 1 } }), 200)
    expect(other).toEqual(plain)
    expect(plain.outages.size).toBe(0)
  })

  it('리전에 든 요소가 없어도 돌고, 같은 시각이면 어디서 이어 돌아도 같다', () => {
    const architecture = service({ seoul: TWO_MINUTES })
    const midway: SimState = run(architecture, 100 * ONE_SECOND)
    expect(readResult(run(architecture, 100 * ONE_SECOND, midway))).toEqual(resultAt(architecture, 200))
    const alone = { ...architecture, elements: architecture.elements.filter((element) => !isInRegion(element)), connections: architecture.connections.filter(({ from }) => from !== 'dns') }
    expect(errorOf(readResult(step(alone, run(alone, 61 * ONE_SECOND))), 'korea')).toBe(0)
  })
})
