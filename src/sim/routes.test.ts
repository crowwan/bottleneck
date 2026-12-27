// @vitest-environment node
// SPEC-019 리전에 나누기: 사용자마다 어느 리전으로 얼마나 가는가(정책 셋)와 그 몫대로 부르는 계산
import { describe, expect, it } from 'vitest'
import type { Architecture, Connection, Region, RoutingPolicy, SimElement, UserLocation } from './architecture'
import { costOf } from './cost'
import { routeShares, type RouteTarget } from './routes'
import { createState, readResult, step, withoutRemoved, type SimResult } from './step'
import { clusterWith, compute, connect, dns, elementOf, flowOf, HUNDRED, inRegion, loadBalancer, ONE_SECOND, run, source } from './testing'

const SEOUL = 'seoul'
const VIRGINIA = 'virginia'
const REGIONS: readonly Region[] = [
  { id: SEOUL, code: 'ap-northeast-2', cluster: clusterWith({ max: 100 }) },
  { id: VIRGINIA, code: 'us-east-1', cluster: clusterWith({ max: 100 }) },
]

function user(id: string, location: UserLocation, requestsPerSecond: number): SimElement {
  const element = source(id, requestsPerSecond)
  if (element.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...element, settings: { ...element.settings, location } }
}

// 두 리전에 자기 일 0.1초인 컴퓨트 하나씩. 한국 초당 30, 미국 동부 초당 20
const [KOREA, US] = [user('korea', 'korea', 30), user('us', 'usEast', 20)]
const TARGETS = [inRegion(SEOUL, compute('a', HUNDRED)), inRegion(VIRGINIA, compute('b', HUNDRED))]

type Setup = { readonly policy?: RoutingPolicy; readonly a?: Partial<Connection>; readonly b?: Partial<Connection>; readonly front?: Partial<Connection>; readonly elements?: readonly SimElement[] }

function service({ policy = 'latency', a, b, front, elements = [KOREA, US, ...TARGETS] }: Setup = {}): Architecture {
  const users = elements.filter(({ kind }) => kind === 'source')
  return {
    duration: 300,
    regions: REGIONS,
    elements: [...elements, dns('dns', { policy })],
    connections: [...users.map(({ id }) => connect(id, 'dns', front)), connect('dns', 'a', a), connect('dns', 'b', b)],
  }
}

const settled = (architecture: Architecture, seconds = 5) => readResult(run(architecture, seconds * ONE_SECOND))
const timeOf = (result: SimResult, id: string) => result.sources.get(id)?.responseTime
const incomingOf = (result: SimResult) => ['a', 'b'].map((id) => Math.round(elementOf(result, id).incoming * 1e6) / 1e6)
const ratiosOf = (result: SimResult, id: string) => Object.fromEntries(result.routes.filter(({ source }) => source === id).map(({ region, ratio }) => [region, ratio]))

const target = (change: Partial<RouteTarget> = {}): RouteTarget => ({ latencyMs: 0, weight: 100, primary: false, healthy: true, shifted: 0, ...change })

describe('SPEC-019 리전에 나누기 — 리전마다의 몫', () => {
  it('AC-4 지연 기반은 지연이 가장 낮은 하나로 모두 보내고, 같으면 먼저 이은 쪽이다', () => {
    const latencies = (...values: number[]) => routeShares('latency', values.map((latencyMs) => target({ latencyMs })))
    expect(latencies(177, 0, 34)).toEqual([0, 1, 0])
    expect(latencies(91, 34, 34)).toEqual([0, 1, 0])
    expect(latencies(228)).toEqual([1])
  })

  it('AC-5 가중치는 비율대로 나누고, 모두 0 이면 고르게 나눈다', () => {
    const weights = (...values: number[]) => routeShares('weighted', values.map((weight) => target({ weight })))
    expect(weights(100, 100)).toEqual([0.5, 0.5])
    expect(weights(30, 10, 0)).toEqual([0.75, 0.25, 0])
    expect(weights(0, 0)).toEqual([0.5, 0.5])
    expect(weights(255)).toEqual([1])
  })

  it('AC-6 장애 조치는 주 하나로 모두 보낸다. 정하지 않았으면 먼저 이은 쪽이 주다', () => {
    expect(routeShares('failover', [target(), target({ primary: true }), target()])).toEqual([0, 1, 0])
    expect(routeShares('failover', [target(), target()])).toEqual([1, 0])
  })

  it('이어진 리전이 없으면 몫도 없다', () => {
    for (const policy of ['latency', 'weighted', 'failover'] as const) expect(routeShares(policy, [])).toEqual([])
  })

  it('다른 리전으로 옮겨 간 비율을 받으면 그만큼 정책대로 남은 리전에 나눈다. 모두 옮겨 가야 하면 평소대로다', () => {
    const gone = { healthy: false, shifted: 1 }
    expect(routeShares('latency', [target(gone), target({ latencyMs: 177 }), target({ latencyMs: 34 })])).toEqual([0, 0, 1])
    expect(routeShares('latency', [target({ healthy: false, shifted: 0.25 }), target({ latencyMs: 177 })])).toEqual([0.75, 0.25])
    expect(routeShares('weighted', [target(gone), target({ weight: 30 }), target({ weight: 10 })])).toEqual([0, 0.75, 0.25])
    expect(routeShares('weighted', [target(gone), target({ weight: 0 })])).toEqual([0, 1])
    expect(routeShares('failover', [target({ primary: true, ...gone }), target(), target()])).toEqual([0, 1, 0])
    expect(routeShares('failover', [target({ primary: true }), target(gone)])).toEqual([1, 0])
    expect(routeShares('weighted', [target(gone), target(gone)])).toEqual([0.5, 0.5])
  })

  it('SPEC-020 AC-6 AC-7 건강한 리전으로만 옮겨 간다: 0 보다 큰 가중치가 모두 건강하지 않으면 0 인 리전, 장애 조치는 첫 건강한 예비, 모두 건강하지 않으면 주', () => {
    const gone = { healthy: false, shifted: 1 }
    expect(routeShares('weighted', [target(gone), target(gone), target({ weight: 0 })])).toEqual([0, 0, 1])
    expect(routeShares('weighted', [target({ healthy: false, shifted: 0.5 }), target({ weight: 0 })])).toEqual([0.5, 0.5])
    expect(routeShares('failover', [target({ primary: true, ...gone }), target(gone), target()])).toEqual([0, 0, 1])
    expect(routeShares('failover', [target(gone), target({ primary: true, ...gone })])).toEqual([0, 1])
    expect(routeShares('latency', [target(gone), target({ latencyMs: 34, ...gone })])).toEqual([1, 0])
  })

  it('SPEC-020 AC-8 돌아오는 중인 리전(건강하지만 옮겨 간 것이 남은)은 건강한 리전으로 친다', () => {
    const returning = { shifted: 0.5 }
    expect(routeShares('latency', [target(returning), target({ latencyMs: 177 })])).toEqual([0.5, 0.5])
    // 다른 리전이 죽으면 그 몫은 돌아오는 중인 리전이 받는다
    expect(routeShares('weighted', [target(returning), target({ healthy: false, shifted: 0.5 })])).toEqual([0.75, 0.25])
    expect(routeShares('latency', [target({ latencyMs: 34, ...returning }), target({ healthy: false, shifted: 0.25 }), target({ latencyMs: 177 })])).toEqual([0.25, 0.75, 0])
  })
})

describe('SPEC-019 리전에 나누기 — 계산', () => {
  it('AC-4 지연 기반: 한국은 서울로, 미국 동부는 버지니아로 모두 가고 둘 다 지연이 없다', () => {
    const result = settled(service())
    expect(incomingOf(result)).toEqual([30, 20])
    expect(ratiosOf(result, 'korea')).toEqual({ [SEOUL]: 1, [VIRGINIA]: 0 })
    expect(ratiosOf(result, 'us')).toEqual({ [SEOUL]: 0, [VIRGINIA]: 1 })
    expect(timeOf(result, 'korea')).toBeCloseTo(0.1, 12)
    expect(timeOf(result, 'us')).toBeCloseTo(0.1, 12)
  })

  it('AC-4 가장 낮은 리전이라도 떨어져 있으면 응답 시간에 그 지연이 더해진다. 처음 상태에도 들어 있다', () => {
    const architecture = service({ elements: [user('japan', 'japan', 10), user('europe', 'centralEurope', 10), ...TARGETS] })
    for (const result of [readResult(createState(architecture)), settled(architecture)]) {
      expect(timeOf(result, 'japan')).toBeCloseTo(0.134, 12) // 서울
      expect(timeOf(result, 'europe')).toBeCloseTo(0.191, 12) // 버지니아
    }
  })

  it('AC-4 리전이 하나만 이어져 있으면 모두 그 리전으로 간다', () => {
    const architecture = service()
    const result = settled({ ...architecture, connections: architecture.connections.filter(({ to }) => to !== 'b') })
    expect(incomingOf(result)).toEqual([50, 0])
    expect(timeOf(result, 'us')).toBeCloseTo(0.277, 12)
  })

  it('AC-5 가중치: 사용자마다 비율대로 나뉘고, 응답 시간은 가는 몫마다의 시간을 몫으로 더한 값이다', () => {
    const result = settled(service({ policy: 'weighted', a: { weight: 30 }, b: { weight: 10 } }))
    expect(incomingOf(result)).toEqual([37.5, 12.5])
    expect(ratiosOf(result, 'korea')).toEqual({ [SEOUL]: 0.75, [VIRGINIA]: 0.25 })
    expect(timeOf(result, 'korea')).toBeCloseTo(0.75 * 0.1 + 0.25 * 0.277, 12)
    expect(timeOf(result, 'us')).toBeCloseTo(0.75 * 0.277 + 0.25 * 0.1, 12)
    expect(incomingOf(settled(service({ policy: 'weighted', a: { weight: 0 }, b: { weight: 0 } })))).toEqual([25, 25])
  })

  it('AC-6 장애 조치: 모두 주 리전으로 가고 예비는 받지 않는다', () => {
    expect(incomingOf(settled(service({ policy: 'failover' })))).toEqual([50, 0])
    const result = settled(service({ policy: 'failover', b: { primary: true } }))
    expect(incomingOf(result)).toEqual([0, 50])
    expect(timeOf(result, 'korea')).toBeCloseTo(0.277, 12)
  })

  it('AC-7 타임아웃과 재시도는 사용자에게서 Route 53 으로 가는 연결의 값이고, 나가는 연결의 값은 보지 않는다', () => {
    // 한국 → 버지니아: 지연 177ms + 자기 일 100ms = 277ms
    const toVirginia = (front: Partial<Connection>) => settled(service({ policy: 'failover', b: { primary: true, timeout: 0.1, retries: 5 }, front }))
    expect(toVirginia({ timeout: 0.3 }).sources.get('korea')?.errorRate).toBe(0)

    const late = toVirginia({ timeout: 0.25, retries: 1 })
    expect(late.sources.get('korea')).toEqual({ responseTime: 0.25, errorRate: 1 })
    expect(late.sources.get('us')).toEqual({ responseTime: expect.closeTo(0.1, 12), errorRate: 0 })
    // 한국은 재시도로 두 배(60), 미국 동부는 그대로(20)
    expect(incomingOf(late)[1]).toBeCloseTo(80, 9)
    expect(flowOf(late, 'korea-dns')).toBeCloseTo(60, 9)
    expect(flowOf(late, 'us-dns')).toBeCloseTo(20, 9)
    expect(flowOf(late, 'dns-b')).toBeCloseTo(80, 9)
  })

  it('AC-7 Route 53 을 지나는 것은 리전의 요소를 바로 부르는 것과 결과가 같다: 넘칠 때의 대기열과 실패도', () => {
    const elements = [user('korea', 'korea', 60), user('us', 'usEast', 90), ...TARGETS]
    const front = { timeout: 2, retries: 1 }
    const through = service({ policy: 'failover', front, elements })
    const direct: Architecture = { ...through, elements, connections: [connect('korea', 'a', front), connect('us', 'a', front)] }
    const [routed, called] = [settled(through, 30), settled(direct, 30)]
    expect(elementOf(called, 'a').timedOut).toBeGreaterThan(0)
    for (const id of ['korea', 'us', 'a', 'b']) expect(elementOf(routed, id), id).toEqual(elementOf(called, id))
    expect(routed.sources).toEqual(called.sources)
  })

  it('AC-7 Route 53 은 지나간 양만 갖는다: 한도 · 시간 · 실패가 없고, 뒤가 무너져도 무너지지 않는다', () => {
    const result = settled(service({ policy: 'failover', elements: [user('korea', 'korea', 500), ...TARGETS] }), 30)
    expect(elementOf(result, 'a').status).toBe('down')
    expect(elementOf(result, 'dns')).toMatchObject({ capacity: null, utilization: null, queue: 0, rejected: 0, timedOut: 0, serviceTime: 0, responseTime: 0, failureRate: 0, status: 'ok' })
    expect(elementOf(result, 'dns').incoming).toBeCloseTo(flowOf(result, 'korea-dns'), 9)
    expect(elementOf(result, 'dns').outgoing).toBe(elementOf(result, 'dns').incoming)
    expect(costOf(service(), result).lines.some(({ id }) => id === 'dns')).toBe(false)
  })

  it('AC-7 가지 않는 사용자의 타임아웃은 그 리전이 기다려 주는 시간을 줄이지 않는다', () => {
    // 미국 동부는 버지니아로 가므로, 짧은 타임아웃(0.5초)이 서울의 대기열을 줄이지 않는다
    const architecture = service({ elements: [user('korea', 'korea', 300), US, ...TARGETS] })
    const connections = architecture.connections.map((connection) => (connection.id === 'us-dns' ? { ...connection, timeout: 0.5 } : connection))
    expect(elementOf(settled({ ...architecture, connections }, 30), 'a').queue).toBeCloseTo(100 * 3, 6)
  })

  it('결과에 사용자마다 리전으로 가는 몫과 나가는 연결로 흐르는 양이 있다', () => {
    const { routes } = settled(service({ policy: 'weighted', a: { weight: 70 }, b: { weight: 30 } }))
    expect(routes.map(({ source, connection, region }) => [source, connection, region])).toEqual([
      ['korea', 'dns-a', SEOUL],
      ['korea', 'dns-b', VIRGINIA],
      ['us', 'dns-a', SEOUL],
      ['us', 'dns-b', VIRGINIA],
    ])
    expect(routes.map(({ flow }) => Math.round(flow * 1e6) / 1e6)).toEqual([21, 9, 14, 6])
    expect(readResult(createState(service())).routes.map(({ ratio, flow }) => [ratio, flow])).toEqual([[1, 0], [0, 0], [0, 0], [1, 0]])
  })

  it('AC-8 도는 동안 정책을 바꾸면 대기열과 시각이 이어지고 다음 걸음부터 새 정책으로 나뉜다', () => {
    const elements = [user('korea', 'korea', 300), US, ...TARGETS]
    const before = run(service({ elements }), 10 * ONE_SECOND)
    const queued = elementOf(readResult(before), 'a').queue
    expect(queued).toBeGreaterThan(100)

    const after = readResult(step(service({ elements, policy: 'failover', b: { primary: true } }), before))
    expect(after.time).toBeCloseTo(10.05, 9)
    expect(incomingOf(after)).toEqual([0, 320])
    // 서울에 서 있던 것은 버려지지 않고 처리 한도(초당 100)만큼 빠진다
    expect(elementOf(after, 'a').timedOut).toBe(0)
    expect(elementOf(after, 'a').queue).toBeCloseTo(queued - 5, 6)
  })

  it('사용자가 Route 53 과 리전의 요소에 같이 이어져 있으면 둘 다 부른다', () => {
    const architecture = service({ elements: [KOREA, ...TARGETS] })
    const result = settled({ ...architecture, connections: [...architecture.connections, connect('korea', 'b')] })
    expect(incomingOf(result)).toEqual([30, 30])
    expect(timeOf(result, 'korea')).toBeCloseTo(0.1 + 0.277, 12)
  })

  it('로드 밸런서로 이어도 같고, 나가는 연결이 없으면 아무 데도 가지 않는다', () => {
    const balancers = [inRegion(SEOUL, loadBalancer('a', 1000)), inRegion(VIRGINIA, loadBalancer('b', 1000))]
    expect(incomingOf(settled(service({ elements: [KOREA, US, ...balancers] })))).toEqual([30, 20])

    const architecture = service()
    const result = settled({ ...architecture, connections: architecture.connections.filter(({ from }) => from !== 'dns') })
    expect(incomingOf(result)).toEqual([0, 0])
    expect(result.routes).toEqual([])
    expect(elementOf(result, 'dns').incoming).toBe(0)
  })

  it('요소를 지우면 그것이 끝인 길도 상태에서 빠진다', () => {
    const architecture = service()
    const state = run(architecture, ONE_SECOND)
    const left = { ...architecture, elements: architecture.elements.filter(({ id }) => id !== 'b'), connections: architecture.connections.filter(({ to }) => to !== 'b') }
    expect(readResult(withoutRemoved(left, state)).routes.map(({ connection }) => connection)).toEqual(['dns-a', 'dns-a'])
  })
})
