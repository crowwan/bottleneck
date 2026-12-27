// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture } from './architecture'
import { seoulOnly } from './products'
import { judgeElement } from './status'
import { createState, readResult, STEP_SECONDS, type ElementResult, type QueueResult, type SimState } from './step'
import { cache, compute, connect, db, elementOf, externalApi, HUNDRED, LARGE, loadBalancer, ONE_SECOND, queue, run, source, ROOMY_CLUSTER } from './testing'

function read(state: SimState, id: string): ElementResult {
  return elementOf(readResult(state), id)
}

function queueOf(state: SimState, id: string): QueueResult {
  const found = readResult(state).queues.get(id)
  if (!found) throw new Error(`결과에 큐 ${id} 가 없다`)
  return found
}

// 발생원 → 처리 한도 초당 100 인 컴퓨트. 기다림 한계 3초(대기열 300 건까지)
function single(rate: number): Architecture {
  return {
    duration: 300,
    regions: seoulOnly(ROOMY_CLUSTER),
    elements: [source('s', rate), compute('c', HUNDRED)],
    connections: [connect('s', 'c')],
  }
}

describe('SPEC-001 흐름 계산 — 문제 신호와 상태', () => {
  it('처음 상태는 모든 요소가 괜찮음이고 먼저 무너진 곳이 없다', () => {
    const result = readResult(createState(single(500)))
    for (const element of result.elements.values()) {
      expect(element.status).toBe('ok')
      expect(element.downAt).toBeNull()
      expect(element.downRole).toBeNull()
    }
    expect(result.firstDown).toBeNull()
  })

  it('AC-26 사용률 70% 아래면 괜찮음, 70% 이상이면 아슬아슬이다(100% 아래면 무너짐이 아니다)', () => {
    expect(read(run(single(50), ONE_SECOND), 'c').status).toBe('ok')
    expect(read(run(single(69), ONE_SECOND), 'c').status).toBe('ok')
    expect(read(run(single(70), ONE_SECOND), 'c').status).toBe('warn')
    const high = read(run(single(95), ONE_SECOND), 'c')
    expect(high.utilization).toBeCloseTo(0.95, 10)
    expect(high.status).toBe('warn')
    expect(high.downAt).toBeNull()
    // 처리 한도가 없는 발생원은 사용률로는 늘 괜찮음이다
    expect(read(run(single(95), ONE_SECOND), 's').status).toBe('ok')
  })

  it('AC-26 사용률이 100% 이상이면 거절·타임아웃이 없어도 무너짐이다', () => {
    // 초당 150 이 들어와 대기열이 쌓이는 중. 대기열 300 건까지는 타임아웃이 없다
    const state = run(single(150), 1)
    const c = read(state, 'c')
    expect(c.rejected).toBe(0)
    expect(c.timedOut).toBe(0)
    expect(c.utilization).toBeGreaterThanOrEqual(1)
    expect(c.status).toBe('down')
    expect(c.downAt).toBeCloseTo(STEP_SECONDS, 10)
  })

  it('AC-26 거절·타임아웃이 있으면 무너짐이다', () => {
    // 로드 밸런서는 넘치는 양을 거절한다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 150), loadBalancer('lb', 100)],
      connections: [connect('s', 'lb')],
    }
    const lb = read(run(architecture, 1), 'lb')
    expect(lb.rejected).toBeGreaterThan(0)
    expect(lb.status).toBe('down')

    // 지금 계산에서는 거절·타임아웃이 있으면 사용률도 100% 이상이라, 사용률이 낮은데 거절만 있는 경우는 판정 규칙으로 본다
    expect(judgeElement({ utilization: 0.5, rejected: 1, timedOut: 0 }, false)).toBe('down')
    expect(judgeElement({ utilization: 0.5, rejected: 0, timedOut: 1 }, false)).toBe('down')
    expect(judgeElement({ utilization: null, rejected: 1, timedOut: 0 }, false)).toBe('down')
    expect(judgeElement({ utilization: 0.5, rejected: 0, timedOut: 0 }, false)).toBe('ok')
  })

  it('AC-26 뒤에서 거슬러 온 실패만으로는 무너짐이 아니다(거절·타임아웃은 그 요소 자신의 것)', () => {
    // 외부 API 는 초당 50 까지라 절반을 거절한다. 로드 밸런서는 실패 비율 0.5 를 받지만 사용률은 10% 다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 100), loadBalancer('lb', 1000), compute('c', LARGE), externalApi('x', { limitPerMinute: 3000 })],
      connections: [connect('s', 'lb'), connect('lb', 'c'), connect('c', 'x', { timeout: 10 })],
    }
    const state = run(architecture, ONE_SECOND)
    const lb = read(state, 'lb')
    expect(lb.failureRate).toBeGreaterThan(0.4)
    expect(lb.status).toBe('ok')
    expect(read(state, 'x').status).toBe('down')
  })

  it('AC-27 무너진 요소는 사용률이 90% 아래로 내려가고 거절·타임아웃이 없어야 풀린다', () => {
    // 초당 150 으로 1초: 무너짐(첫 걸음에 무너졌다)
    let state = run(single(150), ONE_SECOND)
    expect(read(state, 'c').status).toBe('down')
    expect(read(state, 'c').downAt).toBeCloseTo(STEP_SECONDS, 10)

    // 초당 95 로 내린다: 대기열이 10초 동안 빠지고, 다 빠진 뒤에도 사용률 95% 라 그대로 무너짐
    state = run(single(95), 15 * ONE_SECOND, state)
    expect(read(state, 'c').queue).toBeCloseTo(0, 6)
    expect(read(state, 'c').utilization).toBeCloseTo(0.95, 6)
    expect(read(state, 'c').status).toBe('down')
    expect(read(state, 'c').downAt).toBeCloseTo(STEP_SECONDS, 10) // 무너진 시각은 그대로다

    // 90% 에서도 아직 풀리지 않는다
    state = run(single(90), ONE_SECOND, state)
    expect(read(state, 'c').status).toBe('down')

    // 85% 로 내려가면 풀린다. 70% 이상이라 아슬아슬, 무너진 시각은 지운다
    state = run(single(85), 1, state)
    expect(read(state, 'c').status).toBe('warn')
    expect(read(state, 'c').downAt).toBeNull()
    expect(read(state, 'c').downRole).toBeNull()

    // 다시 무너지면 새 시각이다
    state = run(single(150), 1, state)
    expect(read(state, 'c').status).toBe('down')
    expect(read(state, 'c').downAt).toBeCloseTo(readResult(state).time, 10)

    // 사용률이 낮아도 거절·타임아웃이 남아 있으면 풀리지 않는다(지금 계산에서는 같이 나타나지 않아 판정 규칙으로 본다)
    expect(judgeElement({ utilization: 0.5, rejected: 1, timedOut: 0 }, true)).toBe('down')
    expect(judgeElement({ utilization: 0.5, rejected: 0, timedOut: 1 }, true)).toBe('down')
    expect(judgeElement({ utilization: 0.5, rejected: 0, timedOut: 0 }, true)).toBe('ok')
  })

  it('AC-28 기대는 요소 가운데 무너진 것이 없으면 원인, 있으면 따라 무너짐이고 먼저 무너진 곳은 원인이다', () => {
    // DB 는 초당 80 까지. 넘쳐서 응답이 2초 넘게 걸리면 c 의 한 건이 2.1초가 되어 c 도 무너진다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 500), compute('c', { count: 1, concurrency: 100, workTime: 0.1 }), db('d', { concurrency: 8, workTime: 0.1 })],
      connections: [connect('s', 'c'), connect('c', 'd', { timeout: 2 })],
    }
    const result = readResult(run(architecture, 5 * ONE_SECOND))
    expect(elementOf(result, 'd').status).toBe('down')
    expect(elementOf(result, 'd').downRole).toEqual({ role: 'cause' })
    expect(elementOf(result, 'c').status).toBe('down')
    expect(elementOf(result, 'c').downRole).toEqual({ role: 'follow', causes: ['d'] })
    expect(elementOf(result, 's').status).toBe('ok')
    expect(result.firstDown).toBe('d')
  })

  it('AC-28 건너서 호출하는 요소가 무너져도 따라 무너짐이다', () => {
    // a → 캐시(멀쩡함) → DB(무너짐). a 는 캐시를 건너 DB 에 기댄다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [
        source('s', 500),
        compute('a', { count: 1, concurrency: 100, workTime: 0.1 }),
        cache('k', { limit: 100000, hitRate: 0 }),
        db('d', { concurrency: 8, workTime: 0.1 }),
      ],
      connections: [connect('s', 'a'), connect('a', 'k'), connect('k', 'd')],
    }
    const result = readResult(run(architecture, 5 * ONE_SECOND))
    expect(elementOf(result, 'k').status).toBe('ok')
    expect(elementOf(result, 'd').downRole).toEqual({ role: 'cause' })
    expect(elementOf(result, 'a').status).toBe('down')
    expect(elementOf(result, 'a').downRole).toEqual({ role: 'follow', causes: ['d'] })
    expect(result.firstDown).toBe('d')
  })

  it('AC-28 따라 무너진 요소가 따라간 원인에는 따라 무너진 요소를 넣지 않는다', () => {
    // a → b → DB 가 모두 무너진다. a 는 b(따라 무너짐)와 DB(원인)에 기대지만 따라간 원인은 DB 하나다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [
        source('s', 500),
        compute('a', { count: 1, concurrency: 100, workTime: 0.1 }),
        compute('b', { count: 1, concurrency: 100, workTime: 0.1 }),
        db('d', { concurrency: 8, workTime: 0.1 }),
      ],
      connections: [connect('s', 'a'), connect('a', 'b'), connect('b', 'd', { timeout: 2 })],
    }
    const result = readResult(run(architecture, 5 * ONE_SECOND))
    expect(elementOf(result, 'd').downRole).toEqual({ role: 'cause' })
    expect(elementOf(result, 'b').downRole).toEqual({ role: 'follow', causes: ['d'] })
    expect(elementOf(result, 'a').status).toBe('down')
    expect(elementOf(result, 'a').downRole).toEqual({ role: 'follow', causes: ['d'] })
  })

  it('AC-28 넣기로는 기대지 않는다: 넣는 큐가 무너져도 넣는 요소는 원인이다', () => {
    // c 는 넘쳐서 무너지고, 꺼내는 요소가 없는 큐는 쌓이기만 해서 무너진다
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 150), compute('c', HUNDRED), queue('q')],
      connections: [connect('s', 'c'), connect('c', 'q')],
    }
    const result = readResult(run(architecture, ONE_SECOND))
    expect(elementOf(result, 'q').status).toBe('down')
    expect(elementOf(result, 'c').status).toBe('down')
    expect(elementOf(result, 'c').downRole).toEqual({ role: 'cause' })
  })

  it('AC-28 먼저 무너진 곳은 원인 가운데서만 고른다: 따라 무너진 요소가 더 먼저 무너졌어도 원인을 가리킨다', () => {
    // c 의 한 건 = 0.1 + DB 응답 시간. DB 의 동시 처리 수를 바꿔 DB 만 나중에 무너지게 한다
    const withDb = (concurrency: number): Architecture => ({
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 150), compute('c', { count: 1, concurrency: 20, workTime: 0.1 }), db('d', { concurrency, workTime: 0.1 })],
      connections: [connect('s', 'c'), connect('c', 'd')],
    })
    // 1초: c 만 넘친다(초당 150 > 100). DB 는 초당 200 까지라 멀쩡하다
    let state = run(withDb(20), ONE_SECOND)
    expect(read(state, 'd').status).toBe('ok')
    expect(read(state, 'c').downRole).toEqual({ role: 'cause' })
    expect(readResult(state).firstDown).toBe('c')

    // DB 를 초당 90 으로 줄이면 DB 가 무너지고 c 는 따라 무너짐이 된다. c 가 먼저 무너졌어도 먼저 무너진 곳은 DB
    state = run(withDb(9), 2 * ONE_SECOND, state)
    const c = read(state, 'c')
    const d = read(state, 'd')
    expect(d.downRole).toEqual({ role: 'cause' })
    expect(c.downRole).toEqual({ role: 'follow', causes: ['d'] })
    expect(c.downAt ?? Infinity).toBeLessThan(d.downAt ?? 0)
    expect(readResult(state).firstDown).toBe('d')

    // DB 를 되돌리면 DB 는 풀리고, 아직 무너져 있는 c 가 다시 원인이 된다. 무너진 시각은 처음 무너진 때 그대로다
    state = run(withDb(20), 2 * ONE_SECOND, state)
    expect(read(state, 'd').status).toBe('ok')
    expect(read(state, 'c').downRole).toEqual({ role: 'cause' })
    expect(read(state, 'c').downAt).toBeCloseTo(STEP_SECONDS, 10)
    expect(readResult(state).firstDown).toBe('c')
  })

  it('AC-28 원인이 둘이면 먼저 무너진 쪽이 먼저 무너진 곳이다', () => {
    // a 가 먼저 무너지고 1초 뒤 b 의 한도를 낮춰 b 도 무너진다. 둘은 서로 기대지 않아 모두 원인이다
    const withLimit = (limitB: number): Architecture => ({
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 100), loadBalancer('a', 50), loadBalancer('b', limitB)],
      connections: [connect('s', 'a'), connect('s', 'b')],
    })
    let state = run(withLimit(1000), ONE_SECOND)
    state = run(withLimit(50), ONE_SECOND, state)
    expect(read(state, 'a').downRole).toEqual({ role: 'cause' })
    expect(read(state, 'b').downRole).toEqual({ role: 'cause' })
    expect(readResult(state).firstDown).toBe('a')
  })

  it('AC-28 원인 둘이 같은 걸음에 무너지면 연결 방향 순서에서 뒤에 있는 쪽이 먼저 무너진 곳이다', () => {
    const elements = [source('s', 100), loadBalancer('a', 50), loadBalancer('b', 50)]
    const connections = [connect('s', 'a'), connect('s', 'b')]
    expect(readResult(run({ duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements, connections }, 1)).firstDown).toBe('b')
    // 놓인 순서를 바꾸면 순서도 바뀐다
    const [s, a, b] = elements
    expect(readResult(run({ duration: 300, regions: seoulOnly(ROOMY_CLUSTER), elements: [s, b, a], connections }, 1)).firstDown).toBe('a')
  })

  it('무너진 요소가 없으면 먼저 무너진 곳이 없다', () => {
    expect(readResult(run(single(80), ONE_SECOND)).firstDown).toBeNull()
  })

  describe('큐와 큐 뒤의 요소', () => {
    // 발생원 → 넉넉한 컴퓨트 → 큐(기다려도 되는 시간 1초) ┄▶ 꺼내기만 하는 w(초당 100)
    function queued(rate: number): Architecture {
      return {
        duration: 300,
        regions: seoulOnly(ROOMY_CLUSTER),
        elements: [source('s', rate), compute('c', LARGE), queue('q', { maxWait: 1 }), compute('w', HUNDRED)],
        connections: [connect('s', 'c'), connect('c', 'q'), connect('q', 'w')],
      }
    }

    it('AC-29 쌓인 것이 없으면 큐는 괜찮음이다', () => {
      const state = run(queued(50), ONE_SECOND)
      expect(queueOf(state, 'q').stored).toBe(0)
      expect(read(state, 'q').status).toBe('ok')
      expect(read(state, 'w').status).toBe('ok')
    })

    it('AC-29 큐는 쌓인 것이 늘면 아슬아슬이고, 꺼내기만 하는 요소는 사용률이 100% 여도 아슬아슬이다', () => {
      // 초당 150 을 넣고 100 만 꺼내 초당 50 씩 쌓인다. 1초 뒤 대기 시간 0.5초 < 1초
      const state = run(queued(150), ONE_SECOND)
      expect(queueOf(state, 'q').growth).toBeGreaterThan(0)
      expect(queueOf(state, 'q').waitTime ?? Infinity).toBeLessThan(1)
      expect(read(state, 'q').status).toBe('warn')
      const w = read(state, 'w')
      expect(w.utilization ?? 0).toBeGreaterThan(0.9999)
      expect(w.status).toBe('warn')
      expect(readResult(state).firstDown).toBeNull()
    })

    it('AC-29 대기 시간이 기다려도 되는 시간을 넘으면 큐는 무너짐(따라 무너짐), 꺼내는 요소도 무너짐(원인)이다', () => {
      // 3초 뒤 쌓인 것 150, 대기 시간 1.5초 > 1초
      const state = run(queued(150), 3 * ONE_SECOND)
      expect(queueOf(state, 'q').waitTime ?? 0).toBeGreaterThan(1)
      const q = read(state, 'q')
      const w = read(state, 'w')
      expect(q.status).toBe('down')
      expect(q.downRole).toEqual({ role: 'follow', causes: ['w'] })
      expect(w.status).toBe('down')
      expect(w.downRole).toEqual({ role: 'cause' })
      expect(readResult(state).firstDown).toBe('w')
    })

    it('AC-29 무너진 큐는 대기 시간이 기다려도 되는 시간의 90% 아래로 내려가야 풀리고, 다 빠지면 괜찮음이다', () => {
      let state = run(queued(150), 3 * ONE_SECOND)
      expect(read(state, 'q').status).toBe('down')

      // 초당 50 으로 내려 초당 50 씩 빠진다. 대기 시간 1초 ~ 0.9초 사이에서도 무너짐이 이어지는지 본다
      let heldBetween = 0
      for (let i = 0; i < 4 * ONE_SECOND; i += 1) {
        state = run(queued(50), 1, state)
        const { stored, waitTime } = queueOf(state, 'q')
        const q = read(state, 'q')
        const w = read(state, 'w')
        if (waitTime === null || waitTime >= 0.9) {
          expect(q.status).toBe('down')
          expect(w.status).toBe('down')
          if (waitTime !== null && waitTime <= 1) heldBetween += 1
        } else if (stored > 0) {
          expect(q.status).toBe('warn') // 쌓인 것이 남아 있으면 빠지는 중이어도 아슬아슬
          expect(w.status).toBe('warn')
        } else {
          // 다 빠진 걸음에는 w 가 남은 것까지 꺼내 사용률이 높을 수 있다. 큐가 무너지지 않았으니 사용률대로다
          expect(q.status).toBe('ok')
          expect(w.status).toBe((w.utilization ?? 0) >= 0.7 ? 'warn' : 'ok')
        }
      }
      expect(heldBetween).toBeGreaterThan(0)
      expect(queueOf(state, 'q').stored).toBe(0)
      expect(read(state, 'w').status).toBe('ok')
      expect(readResult(state).firstDown).toBeNull()
    })

    it('AC-29 꺼내는 요소가 없는 큐는 쌓이면 대기 시간이 끝이 없어 무너짐이고 원인이다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(ROOMY_CLUSTER),
        elements: [source('s', 10), compute('c', LARGE), queue('q')],
        connections: [connect('s', 'c'), connect('c', 'q')],
      }
      const state = run(architecture, 1)
      expect(queueOf(state, 'q').waitTime).toBeNull()
      expect(read(state, 'q').status).toBe('down')
      expect(read(state, 'q').downRole).toEqual({ role: 'cause' })
      expect(readResult(state).firstDown).toBe('q')
    })

    it('AC-29 호출도 받고 꺼내기도 하는 요소는 보통 요소의 규칙을 따른다', () => {
      // w 는 호출로 80 을 받고 남는 20 만큼 큐에서 꺼낸다 → 사용률 100%. 큐는 쌓이지만 아직 무너지지 않았다
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(ROOMY_CLUSTER),
        elements: [
          source('s1', 80),
          source('s2', 30),
          compute('c', LARGE),
          queue('q', { maxWait: 60 }),
          compute('w', HUNDRED),
        ],
        connections: [connect('s1', 'w'), connect('s2', 'c'), connect('c', 'q'), connect('q', 'w')],
      }
      const state = run(architecture, ONE_SECOND)
      expect(read(state, 'q').status).toBe('warn')
      expect(read(state, 'w').utilization).toBeGreaterThanOrEqual(1)
      expect(read(state, 'w').status).toBe('down')
    })
  })
})
