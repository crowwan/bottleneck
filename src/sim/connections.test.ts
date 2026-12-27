// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { seoulOnly } from './products'
import { readResult, step, type QueueResult, type SimResult, type SourceResult } from './step'
import { compute,
  connect,
  db,
  elementOf,
  externalApi,
  flowOf,
  HUNDRED,
  LARGE,
  loadBalancer,
  ONE_SECOND,
  queue,
  run,
  source, ROOMY_CLUSTER } from './testing'

function queueOf(result: SimResult, id: string): QueueResult {
  const found = result.queues.get(id)
  if (!found) throw new Error(`결과에 큐 ${id} 가 없다`)
  return found
}

function sourceOf(result: SimResult, id: string): SourceResult {
  const found = result.sources.get(id)
  if (!found) throw new Error(`결과에 발생원 ${id} 가 없다`)
  return found
}

describe('SPEC-001 흐름 계산 — 한 걸음, 연결', () => {
  it('AC-17 호출: 뒤 요소의 응답 시간이 늘면 앞 요소의 한 건에 걸리는 시간이 늘고 처리 한도가 준다', () => {
    // c 의 한 건 = 자기 일 0.1초 + 비율 0.5 × DB 의 응답 시간. DB 는 초당 80 까지라 넘쳐서 대기열이 쌓인다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 500), compute('c', { count: 1, concurrency: 100, workTime: 0.1 }), db('d', { workTime: 0.1 })],
      connections: [connect('s', 'c'), connect('c', 'd', { share: 0.5, timeout: 60 })],
    }
    const first = elementOf(readResult(run(architecture, 1)), 'c')
    expect(first.capacity).toBeCloseTo(100 / (0.1 + 0.5 * 0.1), 6)

    const before = run(architecture, ONE_SECOND)
    const d = elementOf(readResult(before), 'd')
    expect(d.queue).toBeGreaterThan(0)
    expect(d.responseTime).toBeGreaterThan(0.1)

    // 다음 걸음의 c 는 앞 걸음 DB 의 응답 시간(대기열 포함)으로 한 건을 잰다
    const c = elementOf(readResult(step(architecture, before)), 'c')
    const serviceTime = 0.1 + 0.5 * d.responseTime
    expect(c.capacity).toBeCloseTo(100 / serviceTime, 6)
    expect(c.capacity ?? Infinity).toBeLessThan(first.capacity ?? 0)
  })

  it('AC-18 호출에 걸리는 시간은 타임아웃을 넘지 않는다', () => {
    // DB 는 초당 40, 기다림 한계 0.5초 → 응답 시간 0.5 + 0.2 = 0.7초. c 는 0.5초에서 끊는다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 500), compute('c', { count: 1, concurrency: 1000, workTime: 0.1 }), db('d', { workTime: 0.2 })],
      connections: [connect('s', 'c'), connect('c', 'd', { timeout: 0.5 })],
    }
    const result = readResult(run(architecture, ONE_SECOND * 3))
    const d = elementOf(result, 'd')
    expect(d.responseTime).toBeCloseTo(0.7, 6)
    expect(d.timedOut).toBeGreaterThan(0)

    const c = elementOf(result, 'c')
    expect(c.queue).toBe(0)
    expect(c.responseTime).toBeCloseTo(0.1 + 0.5, 6)
    expect(c.capacity).toBeCloseTo(1000 / 0.6, 6)
    // 발생원의 응답 시간은 자기가 부른 호출에 걸리는 시간이다
    expect(sourceOf(result, 's').responseTime).toBeCloseTo(0.6, 6)
  })

  it('AC-19 넣기: 큐가 쌓여도 넣는 요소의 응답 시간과 처리 한도는 그대로다', () => {
    // 작업 처리는 외부 API 를 2초 기다려 초당 5 만 꺼내고, 꺼낸 것은 모두 거절당해 큐에 남는다
    const worker = compute('worker', { count: 1, concurrency: 10, workTime: 0 })
    const withQueue: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 1000), compute('api', LARGE), queue('q'), worker, externalApi('ext', { limitPerMinute: 0 })],
      connections: [
        connect('s', 'api'),
        // 넣기에는 타임아웃·재시도를 쓰지 않는다
        connect('api', 'q', { share: 0.5, timeout: 0.1, retries: 2 }),
        connect('q', 'worker'),
        connect('worker', 'ext'),
      ],
    }
    const withoutQueue: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 1000), compute('api', LARGE)],
      connections: [connect('s', 'api')],
    }
    // 첫 걸음부터 큐가 쌓인 뒤까지, 넣는 요소의 값은 큐가 없을 때와 같다
    for (const steps of [1, ONE_SECOND * 5]) {
      const result = readResult(run(withQueue, steps))
      const alone = elementOf(readResult(run(withoutQueue, steps)), 'api')
      const api = elementOf(result, 'api')
      expect(api.capacity).toBeCloseTo(alone.capacity ?? 0, 10)
      expect(api.responseTime).toBeCloseTo(alone.responseTime, 10)
      // 넣기는 실패를 돌려보내지 않고, 재시도 배수도 붙지 않는다
      expect(api.failureRate).toBe(0)
      expect(sourceOf(result, 's').errorRate).toBe(0)
      expect(flowOf(result, 'api-q')).toBeCloseTo(500, 6)
    }

    const piled = readResult(run(withQueue, ONE_SECOND * 5))
    expect(queueOf(piled, 'q').stored).toBeGreaterThan(2000)
    expect(elementOf(piled, 'worker').failureRate).toBe(1)
  })

  it('AC-20 꺼내기: 꺼내는 요소는 남는 처리 한도만큼만 꺼내고 나머지는 큐에 남는다', () => {
    // 작업 처리(초당 100)는 호출로 60 을 먼저 받고, 남는 40 만큼 큐에서 꺼낸다. 큐에는 초당 100 이 들어온다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('caller', 60), source('s', 1000), compute('api', LARGE), queue('q'), compute('worker', HUNDRED)],
      connections: [connect('caller', 'worker'), connect('s', 'api'), connect('api', 'q', { share: 0.1 }), connect('q', 'worker')],
    }
    const result = readResult(run(architecture, ONE_SECOND))

    const worker = elementOf(result, 'worker')
    expect(worker.incoming).toBeCloseTo(100, 6)
    expect(worker.outgoing).toBeCloseTo(100, 6)
    expect(worker.queue).toBe(0)
    expect(flowOf(result, 'caller-worker')).toBe(60)
    expect(flowOf(result, 'q-worker')).toBeCloseTo(40, 6)

    // 1초에 100 이 들어와 40 이 빠졌다
    const q = queueOf(result, 'q')
    expect(q.incoming).toBeCloseTo(100, 6)
    expect(q.outgoing).toBeCloseTo(40, 6)
    expect(q.stored).toBeCloseTo(60, 6)
    expect(q.growth).toBeCloseTo(60, 6)
    expect(q.waitTime).toBeCloseTo(60 / 40, 6)
    expect(elementOf(result, 'q').queue).toBeCloseTo(60, 6)
  })

  it('AC-20 한 큐를 여럿이 꺼내면 연결 방향 순서에서 먼저 오는 요소가 먼저 남는 한도만큼 꺼낸다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 1000), compute('api', LARGE), queue('q'), compute('w1', HUNDRED), compute('w2', HUNDRED)],
      connections: [connect('s', 'api'), connect('api', 'q', { share: 0.15 }), connect('q', 'w1'), connect('q', 'w2')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(flowOf(result, 'q-w1')).toBeCloseTo(100, 6)
    expect(flowOf(result, 'q-w2')).toBeCloseTo(50, 6)
    expect(queueOf(result, 'q').stored).toBe(0)
  })

  it('AC-21 꺼낸 일이 뒤 요소의 거절로 실패하면 그만큼 큐에 남는다', () => {
    // 작업 처리는 초당 1,000 까지 꺼내지만 외부 API 는 초당 50 만 받는다. 거절된 950 은 큐로 돌아간다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [
        source('s', 100),
        compute('api', LARGE),
        queue('q'),
        compute('worker', { count: 10, concurrency: 10, workTime: 0 }),
        externalApi('ext', { limitPerMinute: 3000, workTime: 0.1 }),
      ],
      connections: [connect('s', 'api'), connect('api', 'q'), connect('q', 'worker'), connect('worker', 'ext')],
    }
    const atThree = run(architecture, ONE_SECOND * 3)
    const atFour = run(architecture, ONE_SECOND, atThree)
    const before = queueOf(readResult(atThree), 'q')
    const after = readResult(atFour)
    const q = queueOf(after, 'q')

    expect(flowOf(after, 'q-worker')).toBeCloseTo(1000, 6)
    expect(elementOf(after, 'ext').rejected).toBeCloseTo(950, 6)
    expect(q.outgoing).toBeCloseTo(1000, 6)
    expect(q.returned).toBeCloseTo(950, 6)
    // 들어온 100 가운데 외부 API 가 받은 50 만 빠져서, 쌓인 것이 초당 50 씩 는다
    expect(q.stored - before.stored).toBeCloseTo(50, 6)
    expect(q.growth).toBeCloseTo(50, 6)
    expect(q.waitTime).toBeCloseTo(q.stored / 50, 6)
  })

  it('AC-22 재시도 r 번, 뒤 요소 실패 비율 f 일 때 그 호출에 흐르는 양은 (1 + f + … + f^r) 배이고 끝내 실패하는 비율은 f^(r+1) 이다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 100), compute('c', LARGE), externalApi('ext', { limitPerMinute: 3000, workTime: 0.1 })],
      connections: [connect('s', 'c'), connect('c', 'ext', { retries: 2 })],
    }
    const before = run(architecture, ONE_SECOND * 2)
    const f = elementOf(readResult(before), 'ext').failureRate
    expect(f).toBeGreaterThan(0.1)
    expect(f).toBeLessThan(0.9)

    // 다음 걸음은 앞 걸음의 f 로 재시도 배수와 끝내 실패하는 비율을 정한다
    const after = readResult(step(architecture, before))
    const c = elementOf(after, 'c')
    expect(c.outgoing).toBe(100)
    expect(flowOf(after, 'c-ext')).toBeCloseTo(100 * (1 + f + f ** 2), 6)
    expect(c.failureRate).toBeCloseTo(f ** 3, 10)

    // 재시도가 없으면 그대로 흐르고 f 만큼 실패한다
    const noRetry: Architecture = {
      ...architecture,
      connections: [connect('s', 'c'), connect('c', 'ext')],
    }
    const plain = readResult(run(noRetry, ONE_SECOND * 2))
    expect(flowOf(plain, 'c-ext')).toBe(100)
    expect(elementOf(plain, 'c').failureRate).toBeCloseTo(0.5, 10)
  })

  it('AC-23 뒤 요소의 실패는 호출을 거슬러 전달되어 발생원의 오류율에 들어간다', () => {
    // 로드 밸런서가 100 가운데 20 을 거절하고, 남은 80 가운데 외부 API 가 30 을 거절한다 → 성공 50, 오류율 50%
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [
        source('s', 100),
        loadBalancer('lb', 80),
        compute('c', LARGE),
        externalApi('ext', { limitPerMinute: 3000, workTime: 0.1 }),
      ],
      connections: [connect('s', 'lb'), connect('lb', 'c'), connect('c', 'ext')],
    }
    const result = readResult(run(architecture, ONE_SECOND * 3))
    expect(elementOf(result, 'ext').failureRate).toBeCloseTo(30 / 80, 10)
    expect(elementOf(result, 'c').failureRate).toBeCloseTo(30 / 80, 10)
    // 앞에서 이미 실패한 요청은 뒤로 가지 않는다: 0.2 + (1 − 0.2) × 0.375
    expect(elementOf(result, 'lb').failureRate).toBeCloseTo(0.5, 10)
    expect(elementOf(result, 's').failureRate).toBeCloseTo(0.5, 10)
    expect(sourceOf(result, 's').errorRate).toBeCloseTo(0.5, 10)
  })

  it('AC-23 실패 비율은 1 을 넘지 않는다: 여러 호출이 모두 실패할 때', () => {
    // c 의 한 요청은 두 외부 API 를 모두 부르고 둘 다 모두 거절한다. 로드 밸런서는 절반을 거절한다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [
        source('s', 100),
        loadBalancer('lb', 50),
        compute('c', LARGE),
        externalApi('e1', { limitPerMinute: 0 }),
        externalApi('e2', { limitPerMinute: 0 }),
      ],
      connections: [connect('s', 'lb'), connect('lb', 'c'), connect('c', 'e1'), connect('c', 'e2', { retries: 3 })],
    }
    const result = readResult(run(architecture, ONE_SECOND * 3))
    expect(elementOf(result, 'c').failureRate).toBe(1)
    expect(elementOf(result, 'lb').failureRate).toBe(1)
    expect(sourceOf(result, 's').errorRate).toBe(1)
  })

  it('AC-23 실패 비율은 1 을 넘지 않는다: 처리 한도가 줄어 쌓인 대기열이 한꺼번에 타임아웃될 때', () => {
    const before: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 150), compute('c', { count: 10, concurrency: 1, workTime: 0.1 })],
      connections: [connect('s', 'c', { timeout: 2 })],
    }
    const loaded = run(before, ONE_SECOND * 3) // 대기열 100 × 2초 = 200
    // 개수를 1 로 줄이면 대기열 끝이 20 이 되어 180 건이 한 걸음에 타임아웃된다(들어오는 양보다 많다)
    const after: Architecture = { ...before, elements: [source('s', 150), compute('c', { count: 1, concurrency: 1, workTime: 0.1 })] }
    const c = elementOf(readResult(step(after, loaded)), 'c')
    expect(c.timedOut).toBeGreaterThan(c.incoming)
    expect(c.failureRate).toBe(1)
  })

  it('큐 결과: 꺼내는 요소가 없으면 대기 시간은 끝이 없음(null)이고, 쌓인 것이 없으면 0 이다', () => {
    const noConsumer: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 1000), compute('api', LARGE), queue('q')],
      connections: [connect('s', 'api'), connect('api', 'q', { share: 0.02 })],
    }
    const stuck = queueOf(readResult(run(noConsumer, ONE_SECOND)), 'q')
    expect(stuck.stored).toBeCloseTo(20, 6)
    expect(stuck.growth).toBeCloseTo(20, 6)
    expect(stuck.outgoing).toBe(0)
    expect(stuck.waitTime).toBeNull()

    const empty = queueOf(readResult(run({ ...noConsumer, elements: [source('s', 0), compute('api', LARGE), queue('q')] }, 5)), 'q')
    expect(empty.stored).toBe(0)
    expect(empty.growth).toBe(0)
    expect(empty.waitTime).toBe(0)
  })

  it('발생원마다 응답 시간과 오류율을 낸다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('a', 100), source('b', 100), compute('c', HUNDRED), compute('other', LARGE)],
      connections: [connect('a', 'c'), connect('b', 'other')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect([...result.sources.keys()]).toEqual(['a', 'b'])
    expect(sourceOf(result, 'a')).toEqual({ responseTime: elementOf(result, 'c').responseTime, errorRate: 0 })
    expect(sourceOf(result, 'b').responseTime).toBeCloseTo(0.01, 10)
  })
})
