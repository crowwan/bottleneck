// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  createConnection,
  type Architecture,
  type CacheSettings,
  type ComputeSettings,
  type Connection,
  type DbSettings,
  type ExternalApiSettings,
  type SimElement,
} from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { createElement, type ProductId } from './products'
import { createState, readResult, step, STEP_SECONDS, type ElementResult, type SimResult, type SimState } from './step'

// 테스트에 쓸 작은 아키텍처를 만드는 도우미. 값은 제품 기본값에서 필요한 것만 바꾼다
function place(id: string) {
  return { id, name: id, x: 0, y: 0 }
}

function source(id: string, requestsPerSecond: number): SimElement {
  const element = createElement('user', place(id))
  if (element.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...element, settings: { requestsPerSecond } }
}

function loadBalancer(id: string, limit: number): SimElement {
  const element = createElement('alb', place(id))
  if (element.kind !== 'loadBalancer') throw new Error('ALB 는 로드 밸런서다')
  return { ...element, settings: { limit } }
}

function compute(id: string, settings: Partial<ComputeSettings> = {}, product: ProductId = 'eks'): SimElement {
  const element = createElement(product, place(id))
  if (element.kind !== 'compute') throw new Error(`${product} 는 컴퓨트다`)
  return { ...element, settings: { ...element.settings, ...settings } }
}

function cache(id: string, settings: Partial<CacheSettings> = {}): SimElement {
  const element = createElement('elasticache', place(id))
  if (element.kind !== 'cache') throw new Error('ElastiCache 는 캐시다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

function db(id: string, settings: Partial<DbSettings> = {}, product: ProductId = 'rdsSmall'): SimElement {
  const element = createElement(product, place(id))
  if (element.kind !== 'db') throw new Error(`${product} 는 DB 다`)
  return { ...element, settings: { ...element.settings, ...settings } }
}

function externalApi(id: string, settings: Partial<ExternalApiSettings> = {}): SimElement {
  const element = createElement('externalAi', place(id))
  if (element.kind !== 'externalApi') throw new Error('외부 AI API 는 외부 API 다')
  return { ...element, settings: { ...element.settings, ...settings } }
}

function queue(id: string): SimElement {
  return createElement('sqs', place(id))
}

function connect(from: string, to: string, values: Partial<Pick<Connection, 'share' | 'timeout' | 'retries'>> = {}): Connection {
  return { ...createConnection(`${from}-${to}`, from, to), ...values }
}

// 처리 한도 초당 100 인 컴퓨트: 1 × 10 ÷ 0.1초
const HUNDRED = { count: 1, concurrency: 10, workTime: 0.1 }

// 한도가 넉넉한 컴퓨트: 100 × 10 ÷ 0.01초 = 초당 100,000 (호출 시간이 더해져도 충분하다)
const LARGE = { count: 100, concurrency: 10, workTime: 0.01 }

function run(architecture: Architecture, steps: number, from: SimState = createState(architecture)): SimState {
  let state = from
  for (let i = 0; i < steps; i += 1) state = step(architecture, state)
  return state
}

function elementOf(result: SimResult, id: string): ElementResult {
  const found = result.elements.get(id)
  if (!found) throw new Error(`결과에 ${id} 가 없다`)
  return found
}

function flowOf(result: SimResult, connectionId: string): number {
  const found = result.connections.get(connectionId)
  if (!found) throw new Error(`결과에 연결 ${connectionId} 가 없다`)
  return found.flow
}

// 결과의 모든 수(요소와 연결)
function numbersIn(result: SimResult): number[] {
  const numbers = [result.time]
  for (const element of result.elements.values()) {
    for (const value of Object.values(element)) if (typeof value === 'number') numbers.push(value)
  }
  for (const connection of result.connections.values()) numbers.push(connection.flow)
  return numbers
}

// 1초 = 20걸음
const ONE_SECOND = Math.round(1 / STEP_SECONDS)

describe('SPEC-001 흐름 계산 — 한 걸음, 요소 하나', () => {
  it('걸음은 0.05초이고, 결과의 시각은 걸은 수 × 0.05초다', () => {
    const architecture: Architecture = { elements: [source('s', 10)], connections: [] }
    expect(STEP_SECONDS).toBe(0.05)
    expect(readResult(createState(architecture)).time).toBe(0)
    expect(readResult(run(architecture, 30)).time).toBeCloseTo(1.5, 10)
  })

  it('AC-8 들어오는 양이 처리 한도보다 적으면 대기열이 0 이고 나가는 양이 들어오는 양과 같다', () => {
    const architecture: Architecture = {
      elements: [source('s', 80), compute('c', HUNDRED)],
      connections: [connect('s', 'c')],
    }
    const result = readResult(run(architecture, ONE_SECOND * 5))
    const c = elementOf(result, 'c')
    expect(c.incoming).toBe(80)
    expect(c.capacity).toBeCloseTo(100, 10)
    expect(c.queue).toBe(0)
    expect(c.outgoing).toBe(80)
    expect(c.timedOut).toBe(0)
    expect(c.rejected).toBe(0)
    expect(c.utilization).toBeCloseTo(0.8, 10)
    expect(c.responseTime).toBeCloseTo(0.1, 10)
  })

  it('AC-9 들어오는 양이 처리 한도를 넘으면 대기열이 초당 (들어오는 양 − 처리 한도)만큼 늘고, 응답 시간이 대기열 ÷ 처리 한도만큼 늘어난다', () => {
    const architecture: Architecture = {
      elements: [source('s', 150), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const afterOne = elementOf(readResult(run(architecture, ONE_SECOND)), 'c')
    const afterTwo = elementOf(readResult(run(architecture, ONE_SECOND * 2)), 'c')

    expect(afterOne.queue).toBeCloseTo(50, 6)
    expect(afterTwo.queue).toBeCloseTo(100, 6)
    expect(afterOne.outgoing).toBeCloseTo(100, 10)
    // 응답 시간 = 대기열 ÷ 처리 한도 + 한 건에 걸리는 시간(0.1초)
    expect(afterOne.responseTime).toBeCloseTo(50 / 100 + 0.1, 6)
    expect(afterTwo.responseTime).toBeCloseTo(100 / 100 + 0.1, 6)
    expect(afterTwo.timedOut).toBe(0)
  })

  it('사용률은 들어오는 양 ÷ 처리 한도이고, 대기열이 쌓여 있으면 100% 아래로 보이지 않는다', () => {
    const overloaded: Architecture = {
      elements: [source('s', 150), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const loaded = run(overloaded, ONE_SECOND)
    expect(elementOf(readResult(loaded), 'c').utilization).toBeCloseTo(1.5, 10)

    // 들어오는 양을 60 으로 내려도 대기열이 남아 있는 동안은 100%
    const lowered: Architecture = { ...overloaded, elements: [source('s', 60), compute('c', HUNDRED)] }
    const draining = elementOf(readResult(step(lowered, loaded)), 'c')
    expect(draining.queue).toBeGreaterThan(0)
    expect(draining.utilization).toBe(1)
  })

  it('AC-10 대기열은 처리 한도 × 기다림 한계에서 멈추고, 넘치는 양은 타임아웃으로 세어진다', () => {
    const architecture: Architecture = {
      elements: [source('s', 1000), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 2 })],
    }
    const c = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'c')
    // 100 × 2초 = 200건에서 멈춘다
    expect(c.queue).toBeCloseTo(200, 6)
    expect(c.outgoing).toBeCloseTo(100, 6)
    expect(c.timedOut).toBeCloseTo(900, 6)
  })

  it('AC-10 기다림 한계는 그 요소로 들어오는 호출의 타임아웃 가운데 가장 짧은 것이다', () => {
    const architecture: Architecture = {
      elements: [source('a', 500), source('b', 500), compute('c', HUNDRED)],
      connections: [connect('a', 'c', { timeout: 2 }), connect('b', 'c', { timeout: 1 })],
    }
    const c = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'c')
    expect(c.queue).toBeCloseTo(100, 6)
    expect(c.timedOut).toBeCloseTo(900, 6)
  })

  it('AC-11 들어오는 양이 다시 줄면 대기열이 남는 한도만큼 줄어 0 이 된다', () => {
    const overloaded: Architecture = {
      elements: [source('s', 150), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const loaded = run(overloaded, ONE_SECOND) // 대기열 50
    const lowered: Architecture = { ...overloaded, elements: [source('s', 50), compute('c', HUNDRED)] }

    // 남는 한도는 초당 100 − 50 = 50 이므로 0.5초에 25 가 준다
    const half = elementOf(readResult(run(lowered, ONE_SECOND / 2, loaded)), 'c')
    expect(half.queue).toBeCloseTo(25, 6)
    expect(half.outgoing).toBeCloseTo(100, 6)

    const drained = elementOf(readResult(run(lowered, ONE_SECOND * 2, loaded)), 'c')
    expect(drained.queue).toBe(0)
    expect(drained.outgoing).toBeCloseTo(50, 10)
    expect(drained.responseTime).toBeCloseTo(0.1, 10)
  })

  it('AC-12 로드 밸런서는 대기열 없이 넘치는 양을 거절로 센다', () => {
    const architecture: Architecture = {
      elements: [source('s', 150), loadBalancer('lb', 100)],
      connections: [connect('s', 'lb')],
    }
    const lb = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'lb')
    expect(lb.queue).toBe(0)
    expect(lb.outgoing).toBe(100)
    expect(lb.rejected).toBe(50)
    expect(lb.timedOut).toBe(0)
  })

  it('AC-12 외부 API 는 대기열 없이 넘치는 양을 거절로 센다 (처리 한도 = 분당 한도 ÷ 60)', () => {
    const architecture: Architecture = {
      elements: [source('s', 150), compute('c', LARGE), externalApi('api', { limitPerMinute: 6000, workTime: 0.1 })],
      connections: [connect('s', 'c'), connect('c', 'api')],
    }
    const api = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'api')
    expect(api.capacity).toBe(100)
    expect(api.incoming).toBeCloseTo(150, 10)
    expect(api.queue).toBe(0)
    expect(api.outgoing).toBe(100)
    expect(api.rejected).toBeCloseTo(50, 10)
    expect(api.timedOut).toBe(0)
  })

  it('AC-13 컴퓨트의 처리 한도는 개수 × 동시 처리 수 ÷ 한 건에 걸리는 시간이다', () => {
    const alone: Architecture = {
      elements: [source('s', 10), compute('c', { count: 4, concurrency: 5, workTime: 0.1 })],
      connections: [connect('s', 'c')],
    }
    const c = elementOf(readResult(run(alone, 1)), 'c')
    expect(c.count).toBe(4)
    expect(c.capacity).toBeCloseTo((4 * 5) / 0.1, 10)

    // 한 건에 걸리는 시간 = 자기 일 0.1초 + 비율 0.5 × DB 의 한 건 0.02초 = 0.11초
    const withCall: Architecture = {
      elements: [source('s', 10), compute('c', { count: 4, concurrency: 5, workTime: 0.1 }), db('d', { workTime: 0.02 })],
      connections: [connect('s', 'c'), connect('c', 'd', { share: 0.5 })],
    }
    const called = elementOf(readResult(run(withCall, 1)), 'c')
    expect(called.capacity).toBeCloseTo((4 * 5) / 0.11, 10)
    expect(called.responseTime).toBeCloseTo(0.11, 10)
  })

  it('DB 의 처리 한도는 동시 처리 수 ÷ 한 건에 걸리는 시간이고, 캐시는 한도 그대로다', () => {
    const architecture: Architecture = {
      elements: [source('s', 10), compute('c', LARGE), cache('k', { limit: 300 }), db('d', { concurrency: 8, workTime: 0.02 })],
      connections: [connect('s', 'c'), connect('c', 'k'), connect('k', 'd')],
    }
    const result = readResult(run(architecture, 1))
    expect(elementOf(result, 'd').capacity).toBeCloseTo(400, 10)
    expect(elementOf(result, 'k').capacity).toBe(300)
  })

  it('AC-14 캐시에서 나가는 호출에는 놓친 것만 흐른다', () => {
    const architecture: Architecture = {
      elements: [source('s', 1000), compute('c', LARGE), cache('k', { hitRate: 0.7 }), db('d', {}, 'rdsLarge')],
      connections: [connect('s', 'c'), connect('c', 'k'), connect('k', 'd', { share: 0.5 })],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(elementOf(result, 'k').outgoing).toBeCloseTo(1000, 6)
    // 처리한 양 × (1 − 적중률) × 비율 = 1000 × 0.3 × 0.5
    expect(flowOf(result, 'k-d')).toBeCloseTo(150, 6)
    expect(elementOf(result, 'd').incoming).toBeCloseTo(150, 6)
  })

  it('AC-14 캐시를 부르는 요소의 한 건에는 캐시 일과 놓친 만큼의 DB 일이 더해진다', () => {
    // 스펙 기준 예시의 API 서버: 0.06 + 0.002 + 0.3 × 0.02 = 0.068초
    const architecture: Architecture = {
      elements: [source('s', 10), compute('api', { count: 16 }), cache('k'), db('d')],
      connections: [connect('s', 'api'), connect('api', 'k'), connect('k', 'd')],
    }
    const api = elementOf(readResult(run(architecture, 1)), 'api')
    expect(api.responseTime).toBeCloseTo(0.068, 10)
    expect(api.capacity).toBeCloseTo((16 * 8) / 0.068, 6)
  })

  it('AC-15 로드 밸런서의 나가는 호출이 둘이면 비율대로 나뉘고, 둘의 합은 처리한 양과 같다', () => {
    const architecture: Architecture = {
      elements: [source('s', 1000), loadBalancer('lb', 800), compute('a', LARGE), compute('b', LARGE)],
      // 비율 1 : 3 은 합이 1 이 되게 0.25 : 0.75 로 맞춘다
      connections: [connect('s', 'lb'), connect('lb', 'a', { share: 1 }), connect('lb', 'b', { share: 3 })],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    const lb = elementOf(result, 'lb')
    expect(lb.outgoing).toBe(800)
    expect(flowOf(result, 'lb-a')).toBeCloseTo(200, 10)
    expect(flowOf(result, 'lb-b')).toBeCloseTo(600, 10)
    expect(flowOf(result, 'lb-a') + flowOf(result, 'lb-b')).toBeCloseTo(lb.outgoing, 10)
    expect(elementOf(result, 'a').incoming).toBeCloseTo(200, 10)
  })

  it('로드 밸런서가 아닌 종류는 나가는 호출마다 따로 비율을 곱한다', () => {
    const architecture: Architecture = {
      elements: [source('s', 1000), compute('c', LARGE), cache('k'), queue('q')],
      connections: [connect('s', 'c'), connect('c', 'k', { share: 1 }), connect('c', 'q', { share: 0.02 })],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(flowOf(result, 'c-k')).toBeCloseTo(1000, 6)
    expect(flowOf(result, 'c-q')).toBeCloseTo(20, 6)
  })

  it('AC-16 처리 한도가 0 인 요소는 들어오는 양을 모두 타임아웃·거절로 세고 결과에 NaN·무한대가 없다', () => {
    const architecture: Architecture = {
      elements: [
        source('s1', 100),
        compute('c0', { count: 0 }),
        compute('c00', { count: 0, workTime: 0 }),
        source('s2', 100),
        loadBalancer('lb0', 0),
        source('s3', 100),
        compute('big', LARGE),
        db('d0', { concurrency: 0 }),
        cache('k0', { limit: 0 }),
        externalApi('api0', { limitPerMinute: 0 }),
      ],
      connections: [
        connect('s1', 'c0'),
        connect('s1', 'c00'),
        connect('s2', 'lb0'),
        connect('s3', 'big'),
        connect('big', 'd0'),
        connect('big', 'k0'),
        connect('big', 'api0'),
      ],
    }
    const result = readResult(run(architecture, ONE_SECOND * 3))

    // 대기열이 있는 종류는 타임아웃으로
    for (const id of ['c0', 'c00', 'd0', 'k0']) {
      const element = elementOf(result, id)
      expect(element.capacity).toBe(0)
      expect(element.incoming).toBeCloseTo(100, 10)
      expect(element.timedOut).toBeCloseTo(100, 10)
      expect(element.outgoing).toBe(0)
      expect(element.queue).toBe(0)
    }
    // 대기열이 없는 종류는 거절로
    for (const id of ['lb0', 'api0']) {
      const element = elementOf(result, id)
      expect(element.capacity).toBe(0)
      expect(element.rejected).toBeCloseTo(100, 10)
      expect(element.outgoing).toBe(0)
    }
    expect(flowOf(result, 'big-d0')).toBeCloseTo(100, 10)
    expect(numbersIn(result).every(Number.isFinite)).toBe(true)
  })

  it('한 건에 걸리는 시간이 0 인 컴퓨트는 처리 한도가 없고(null) 결과에 무한대가 없다', () => {
    const architecture: Architecture = {
      elements: [source('s', 100), compute('c', { workTime: 0 })],
      connections: [connect('s', 'c')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    const c = elementOf(result, 'c')
    expect(c.capacity).toBeNull()
    expect(c.utilization).toBeNull()
    expect(c.outgoing).toBe(100)
    expect(c.queue).toBe(0)
    expect(numbersIn(result).every(Number.isFinite)).toBe(true)
  })

  it('발생원이 여럿이면 더하고, 아무 데도 이어지지 않은 요소는 들어오는 양 0 이다', () => {
    const architecture: Architecture = {
      elements: [source('a', 30), source('b', 70), compute('c', LARGE), compute('lonely', LARGE), db('d')],
      connections: [connect('a', 'c'), connect('b', 'c')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(elementOf(result, 'c').incoming).toBe(100)
    expect(elementOf(result, 'a').outgoing).toBe(30)
    expect(elementOf(result, 'lonely').incoming).toBe(0)
    expect(elementOf(result, 'd').incoming).toBe(0)
  })

  it('발생원이 없거나 초당 요청 수가 0 이면 모든 흐름이 0 이다', () => {
    const architecture: Architecture = {
      elements: [source('s', 0), loadBalancer('lb', 100), compute('c', HUNDRED), db('d')],
      connections: [connect('s', 'lb'), connect('lb', 'c'), connect('c', 'd')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    for (const connection of result.connections.values()) expect(connection.flow).toBe(0)
    for (const element of result.elements.values()) {
      expect(element.incoming).toBe(0)
      expect(element.queue).toBe(0)
    }
  })

  it('연결마다 방식과 흐르는 양을 낸다: 넣기에는 나가는 양 × 비율이 흐르고, 꺼내기는 아직 0 이다', () => {
    const architecture: Architecture = {
      elements: [source('s', 1000), compute('api', LARGE), queue('q'), compute('worker', LARGE)],
      connections: [connect('s', 'api'), connect('api', 'q', { share: 0.02 }), connect('q', 'worker')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(result.connections.get('s-api')).toEqual({ mode: 'call', flow: 1000 })
    expect(result.connections.get('api-q')?.mode).toBe('enqueue')
    expect(flowOf(result, 'api-q')).toBeCloseTo(20, 6)
    expect(result.connections.get('q-worker')).toEqual({ mode: 'dequeue', flow: 0 })
    expect(elementOf(result, 'q').incoming).toBeCloseTo(20, 6)
  })

  it('처음 상태는 흐름이 없고 대기열이 0 이며, 컴퓨트의 지금 개수는 설정값의 개수다', () => {
    const architecture: Architecture = {
      elements: [source('s', 100), compute('c', { count: 3 }), db('d')],
      connections: [connect('s', 'c'), connect('c', 'd')],
    }
    const result = readResult(createState(architecture))
    expect(result.time).toBe(0)
    expect(elementOf(result, 'c').count).toBe(3)
    expect(elementOf(result, 'd').count).toBeNull()
    expect(elementOf(result, 'c').queue).toBe(0)
    expect(flowOf(result, 'c-d')).toBe(0)
  })

  it('AC-35 같은 아키텍처에서 같은 수만큼 걸으면 결과가 완전히 같다', () => {
    // 기준 예시를 초당 1,500 으로 넘치게 해서 DB 에 대기열이 생기는 쪽까지 본다
    const architecture: Architecture = {
      ...BASELINE_ARCHITECTURE,
      elements: BASELINE_ARCHITECTURE.elements.map((element) => (element.id === 'user' ? source('user', 1500) : element)),
    }
    const first = run(architecture, ONE_SECOND * 10)
    const second = run(architecture, ONE_SECOND * 10)
    expect(readResult(second)).toEqual(readResult(first))
    expect(elementOf(readResult(first), 'db').queue).toBeGreaterThan(0)
  })

  it('한 걸음은 받은 상태를 바꾸지 않고 새 상태를 돌려준다', () => {
    const architecture: Architecture = {
      elements: [source('s', 150), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const before = run(architecture, 3)
    const snapshot = readResult(before)
    const after = step(architecture, before)
    expect(after).not.toBe(before)
    expect(readResult(before)).toEqual(snapshot)
    expect(elementOf(readResult(after), 'c').queue).toBeGreaterThan(elementOf(snapshot, 'c').queue)
  })

  it('AC-6 같은 종류의 두 제품에 같은 설정값을 주면 계산 결과가 같다', () => {
    const shared = { count: 4, concurrency: 8, workTime: 0.05, autoscale: null }
    const withProducts = (computeProduct: ProductId, dbProduct: ProductId): Architecture => ({
      elements: [
        source('s', 900),
        compute('c', shared, computeProduct),
        db('d', { concurrency: 12, workTime: 0.03 }, dbProduct),
      ],
      connections: [connect('s', 'c'), connect('c', 'd', { share: 0.5 })],
    })
    const eksAndSmall = readResult(run(withProducts('eks', 'rdsSmall'), ONE_SECOND * 5))
    const lambdaAndLarge = readResult(run(withProducts('lambda', 'rdsLarge'), ONE_SECOND * 5))
    expect(lambdaAndLarge).toEqual(eksAndSmall)
    // 넘친 상태에서도 같은지 본다
    expect(elementOf(eksAndSmall, 'c').queue).toBeGreaterThan(0)
  })
})
