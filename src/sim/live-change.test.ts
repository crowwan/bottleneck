// @vitest-environment node
// 도는 중에 설정값을 바꾸기 (SPEC-001 "한 걸음" 아래, AC-36)
// 화면은 설정이 바뀌면 새 아키텍처 객체를 만들어 step(새 아키텍처, 상태) 를 부른다
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { readResult, step, STEP_SECONDS } from './step'
import { compute, connect, db, elementOf, flowOf, HUNDRED, LARGE, ONE_SECOND, queue, run, source } from './testing'

// 아키텍처에서 요소 하나의 설정값을 바꾼 새 아키텍처
function withElement(architecture: Architecture, id: string, change: (element: SimElement) => SimElement): Architecture {
  return {
    ...architecture,
    elements: architecture.elements.map((element) => (element.id === id ? change(element) : element)),
  }
}

function withCount(architecture: Architecture, id: string, count: number): Architecture {
  return withElement(architecture, id, (element) =>
    element.kind === 'compute' ? { ...element, settings: { ...element.settings, count } } : element,
  )
}

function withRequests(architecture: Architecture, id: string, requestsPerSecond: number): Architecture {
  return withElement(architecture, id, (element) =>
    element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element,
  )
}

// 초당 150 → 처리 한도 초당 100 인 컴퓨트. 1초 뒤 대기열 50
const OVERLOADED: Architecture = {
  duration: 300,
  elements: [source('s', 150), compute('c', HUNDRED)],
  connections: [connect('s', 'c', { timeout: 60 })],
}

describe('SPEC-001 흐름 계산 — 도는 중에 설정값 바꾸기', () => {
  it('AC-36 도는 중에 파드 수를 바꾸면 대기열과 시각이 이어지고 다음 걸음부터 새 처리 한도로 계산된다', () => {
    const before = run(OVERLOADED, ONE_SECOND)
    expect(elementOf(readResult(before), 'c').queue).toBeCloseTo(50, 6)

    const after = readResult(step(withCount(OVERLOADED, 'c', 2), before))
    const c = elementOf(after, 'c')
    expect(after.time).toBeCloseTo(1 + STEP_SECONDS, 10)
    expect(c.count).toBe(2)
    expect(c.capacity).toBeCloseTo(200, 10)
    // 쌓여 있던 50 에 이번 걸음 (150 − 200) × 0.05 = −2.5
    expect(c.queue).toBeCloseTo(47.5, 6)
  })

  it('AC-36 기준 예시에서 API 서버의 파드 수를 바꾸면 대기열이 이어지고 처리 한도가 파드 수에 맞춰 바뀐다', () => {
    const busy = withRequests(BASELINE_ARCHITECTURE, 'user', 1500)
    const before = run(busy, ONE_SECOND * 10)
    const previous = elementOf(readResult(before), 'api')
    expect(previous.queue).toBeGreaterThan(0)

    const unchanged = elementOf(readResult(step(busy, before)), 'api')
    const after = readResult(step(withCount(busy, 'api', 24), before))
    const api = elementOf(after, 'api')
    expect(after.time).toBeCloseTo(10 + STEP_SECONDS, 10)
    expect(api.count).toBe(24)
    // 한 건에 걸리는 시간은 같은 앞 걸음 값에서 구하므로 처리 한도는 파드 수에 비례한다
    expect(api.capacity ?? 0).toBeCloseTo(((unchanged.capacity ?? 0) * 24) / 16, 6)
    // 대기열은 앞 걸음의 대기열에서 이어진다: 쌓여 있던 것 + (들어오는 양 − 나가는 양) × 걸음, 한도 × 타임아웃 3초까지
    const expectedQueue = Math.min(previous.queue + (api.incoming - api.outgoing) * STEP_SECONDS, (api.capacity ?? 0) * 3)
    expect(api.queue).toBeCloseTo(expectedQueue, 6)
  })

  it('자동 확장이 켜진 채 설정값의 개수를 바꾸면 지금 개수를 새 설정값으로 다시 맞춘다', () => {
    const autoscale: AutoscaleSettings = { enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, startupTime: 0 }
    const architecture: Architecture = {
      duration: 300,
      elements: [source('s', 1000), compute('c', { ...HUNDRED, autoscale })],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const before = run(architecture, ONE_SECOND * 3)
    expect(elementOf(readResult(before), 'c').count).toBe(4)

    const after = elementOf(readResult(step(withCount(architecture, 'c', 2), before)), 'c')
    expect(after.count).toBe(2)
    expect(after.capacity).toBeCloseTo(200, 10)
  })

  it('자동 확장의 최대를 지금 개수 아래로 낮추면 다음 걸음부터 최대로 줄인다', () => {
    const autoscale: AutoscaleSettings = { enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, startupTime: 0 }
    const architecture: Architecture = {
      duration: 300,
      elements: [source('s', 1000), compute('c', { ...HUNDRED, autoscale })],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const before = run(architecture, ONE_SECOND * 3)
    expect(elementOf(readResult(before), 'c').count).toBe(4)

    const lowered = withElement(architecture, 'c', (element) =>
      element.kind === 'compute' ? { ...element, settings: { ...element.settings, autoscale: { ...autoscale, max: 3 } } } : element,
    )
    expect(elementOf(readResult(step(lowered, before)), 'c').count).toBe(3)
  })

  it('초당 요청 수를 바꾸면 대기열이 이어지고 다음 걸음부터 새 양이 들어온다', () => {
    const before = run(OVERLOADED, ONE_SECOND)
    const c = elementOf(readResult(step(withRequests(OVERLOADED, 's', 50), before)), 'c')
    expect(c.incoming).toBe(50)
    // 쌓여 있던 50 에 (50 − 100) × 0.05 = −2.5
    expect(c.queue).toBeCloseTo(47.5, 6)
  })

  it('타임아웃을 줄이면 다음 걸음부터 대기열이 새 한계까지만 남고 넘친 것은 타임아웃이다', () => {
    const before = run(OVERLOADED, ONE_SECOND)
    const shorter: Architecture = { ...OVERLOADED, connections: [connect('s', 'c', { timeout: 0.2 })] }
    const c = elementOf(readResult(step(shorter, before)), 'c')
    // 한계 = 100 × 0.2 = 20. 남을 것 = 50 + (150 − 100) × 0.05 = 52.5 → 32.5 가 넘쳐 초당 650
    expect(c.queue).toBeCloseTo(20, 6)
    expect(c.timedOut).toBeCloseTo(650, 6)
  })

  it('비율을 바꾸면 다음 걸음부터 그 연결에 흐르는 양이 바뀐다', () => {
    const architecture: Architecture = {
      duration: 300,
      elements: [source('s', 100), compute('c', LARGE), db('d', { concurrency: 1000 })],
      connections: [connect('s', 'c'), connect('c', 'd')],
    }
    const before = run(architecture, ONE_SECOND)
    expect(flowOf(readResult(before), 'c-d')).toBeCloseTo(100, 6)

    const halved: Architecture = { ...architecture, connections: [connect('s', 'c'), connect('c', 'd', { share: 0.5 })] }
    expect(flowOf(readResult(step(halved, before)), 'c-d')).toBeCloseTo(50, 6)
  })

  it('요소와 연결을 더하면 새 요소는 처음 상태(대기열 0)로 시작하고 남은 요소의 상태는 이어진다', () => {
    const before = run(OVERLOADED, ONE_SECOND)
    const added: Architecture = {
      duration: 300,
      elements: [...OVERLOADED.elements, compute('d', LARGE)],
      connections: [...OVERLOADED.connections, connect('c', 'd')],
    }
    const after = readResult(step(added, before))
    // c 의 대기열은 이어진다
    expect(elementOf(after, 'c').queue).toBeCloseTo(52.5, 6)
    // d 는 처음 상태에서 시작해 c 가 내보낸 만큼 받는다
    const d = elementOf(after, 'd')
    expect(d.incoming).toBeCloseTo(100, 6)
    expect(d.queue).toBe(0)
    expect(flowOf(after, 'c-d')).toBeCloseTo(100, 6)
    expect(after.time).toBeCloseTo(1 + STEP_SECONDS, 10)
  })

  it('요소와 연결을 빼면 그 상태는 사라지고 남은 요소의 상태는 이어진다', () => {
    // 꺼내는 요소가 없어 큐에 쌓이기만 한다(1초에 100)
    const withQueue: Architecture = {
      duration: 300,
      elements: [source('s', 150), compute('c', HUNDRED), queue('q')],
      connections: [connect('s', 'c', { timeout: 60 }), connect('c', 'q')],
    }
    const before = run(withQueue, ONE_SECOND)
    const removed: Architecture = {
      duration: 300,
      elements: [source('s', 150), compute('c', HUNDRED)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
    const after = readResult(step(removed, before))
    expect([...after.elements.keys()].sort()).toEqual(['c', 's'])
    expect([...after.connections.keys()]).toEqual(['s-c'])
    expect(after.queues.size).toBe(0)
    expect(elementOf(after, 'c').queue).toBeCloseTo(52.5, 6)

    // 같은 id 로 다시 더하면 처음 상태(쌓인 것 0)에서 시작한다: 빼기 전에 쌓인 100 은 돌아오지 않는다
    expect(before.queues.get('q')?.stored).toBeCloseTo(100, 6)
    const readded = readResult(step(withQueue, step(removed, before)))
    expect(readded.queues.get('q')?.stored).toBeCloseTo(100 * STEP_SECONDS, 6)
  })
})
