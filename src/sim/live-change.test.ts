// @vitest-environment node
// 도는 중에 설정값을 바꾸기 (SPEC-001 "한 걸음" 아래, AC-36)
// 화면은 설정이 바뀌면 새 아키텍처 객체를 만들어 step(새 아키텍처, 상태) 를 부른다
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, ComputeSettings, NodeSettings, SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from './products'
import { createState, readResult, step, STEP_SECONDS, type SimState } from './step'
import { OLD_LIFECYCLE, clusterOf, compute, connect, db, elementOf, flowOf, HUNDRED, LARGE, ONE_SECOND, queue, run, source, ROOMY_CLUSTER } from './testing'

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
  regions: seoulOnly(ROOMY_CLUSTER),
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
    const autoscale: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, startupTime: 0 }
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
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
    const autoscale: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 10, targetUtilization: 0.7, interval: 1, startupTime: 0 }
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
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
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 150), compute('c', HUNDRED), queue('q')],
      connections: [connect('s', 'c', { timeout: 60 }), connect('c', 'q')],
    }
    const before = run(withQueue, ONE_SECOND)
    const removed: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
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

describe('SPEC-006 클러스터 펼쳐 보기 — 도는 중에 설정값 바꾸기', () => {
  const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 }
  const AUTOSCALE: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 30, targetUtilization: 0.7, interval: 15, step: 'one', scaleDownWait: 0, startupTime: 30 }

  type Change = {
    readonly settings?: Partial<ComputeSettings>
    readonly autoscale?: Partial<AutoscaleSettings>
    readonly nodes?: Partial<NodeSettings>
  }

  // 늘 넘치는 컴퓨트. 파드 4(노드 하나가 가득)에서 시작한다
  function clustered({ settings, autoscale, nodes }: Change = {}): Architecture {
    const all = { ...HUNDRED, count: 4, ...settings, autoscale: { ...AUTOSCALE, ...autoscale } }
    return {
      duration: 300,
      regions: seoulOnly({ nodes: { ...NODES, ...nodes } }),
      elements: [source('s', 100_000), compute('c', all)],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
  }

  function view(state: SimState) {
    const result = readResult(state)
    const { count, starting, unplaced } = elementOf(result, 'c')
    return [count, starting, unplaced, clusterOf(result).nodes.map(({ number, up, pods }) => `${number}${up ? '' : '~'}:${pods.length}`).join(' ')]
  }

  // 80초: 도는 중 4, 뜨는 중 4(75초에 노드 2 에 놓임), 자리 없음 1, 노드 3 뜨는 중(135초까지)
  const middle = run(clustered(), ONE_SECOND * 80)
  const after = (change: Change, seconds = 0) => run(clustered(change), 1 + ONE_SECOND * seconds, middle)

  it('바꾸기 전의 모습', () => {
    expect(view(middle)).toEqual([4, 4, 1, '1:4 2:4 3~:0'])
  })

  // SPEC-010: 처음 상태로 맞추는 것은 그 Deployment 의 파드뿐이라, 뜨는 중이던 노드 3 은 그대로 뜨고 있다(노드 줄이기가 치운다)
  it('AC-10 개수를 바꾸면 처음 상태로 다시 맞추고 확인 주기를 새로 센다. 시각과 대기열은 이어진다', () => {
    const changed = after({ settings: { count: 6 } })
    expect(view(changed)).toEqual([6, 0, 0, '1:4 2:2 3~:0'])
    expect(readResult(changed).time).toBeCloseTo(80 + STEP_SECONDS, 10)
    const queueOf = (state: SimState) => elementOf(readResult(state), 'c').queue
    expect(queueOf(middle)).toBeGreaterThan(0)
    expect(queueOf(changed)).toBeGreaterThan(queueOf(middle))
    // 앞의 주기라면 90초에 확인하지만, 새로 세어 95초(와 한 걸음)다
    expect(view(after({ settings: { count: 6 } }, 14.95))).toEqual([6, 0, 0, '1:4 2:2 3~:0'])
    expect(view(after({ settings: { count: 6 } }, 15))).toEqual([6, 1, 0, '1:4 2:3 3~:0'])
  })

  it('SPEC-012 인스턴스 종류를 바꾸면 처음 상태(설정값의 개수)로 다시 맞춘다', () => {
    expect(view(after({ nodes: { instanceType: 'c7g.large' } }))).toEqual([4, 0, 0, '1:3 2:1'])
  })

  it('AC-10 파드 최대를 낮추면 가장 나중에 만든 파드부터 없앤다', () => {
    expect(view(after({ autoscale: { max: 6 } }))).toEqual([4, 2, 0, '1:4 2:2 3~:0'])
  })

  it('AC-10 파드 최소를 높이면 모자란 파드를 바로 만들어 놓기로 보낸다', () => {
    // 9 → 14: 자리 없음 6. 뜨는 중인 노드 3 의 자리 넷을 넘어, 부르기까지(1초)가 되면 노드 4 도 띄운다
    expect(view(after({ autoscale: { min: 14 } }))).toEqual([4, 4, 6, '1:4 2:4 3~:0'])
    expect(view(after({ autoscale: { min: 14 } }, 0.95))).toEqual([4, 4, 6, '1:4 2:4 3~:0 4~:0'])
  })

  it('AC-10 노드 최대를 낮추면 번호가 높은 노드부터 없애고, 도는 중이던 파드도 자리 없음이 된다', () => {
    expect(view(after({ nodes: { max: 1 } }))).toEqual([4, 0, 5, '1:4'])
    const running = run(clustered(), ONE_SECOND * 110)
    expect(view(running)).toEqual([8, 0, 3, '1:4 2:4 3~:0'])
    expect(view(step(clustered({ nodes: { max: 1 } }), running))).toEqual([4, 0, 7, '1:4'])
  })

  it('AC-10 노드 최소를 높이면 모자란 노드를 띄운다(노드가 뜨는 시간이 걸린다)', () => {
    expect(view(after({ nodes: { min: 5 } }))).toEqual([4, 4, 1, '1:4 2:4 3~:0 4~:0 5~:0'])
  })

  it('파드·노드가 뜨는 시간을 바꾸면 이미 뜨는 중인 것의 시각은 그대로이고 그 뒤의 것부터 바뀐다', () => {
    const change = { autoscale: { startupTime: 5 }, nodes: { startupTime: 10 } }
    // 75초에 놓인 넷은 그대로 105초에, 노드 3 은 135초에 뜬다
    expect(view(after(change, 24.9))).toEqual([4, 4, 2, '1:4 2:4 3~:0'])
    expect(view(after(change, 25))).toEqual([8, 0, 3, '1:4 2:4 3~:0'])
    expect(view(after(change, 54.9))).toEqual([8, 0, 4, '1:4 2:4 3~:0'])
    // 135초에 놓인 것은 5초 뒤에 도는 중이고, 그때 띄운 노드 4 는 10초 뒤(145초)에 뜬다
    expect(view(after(change, 55))).toEqual([8, 4, 1, '1:4 2:4 3:4 4~:0'])
    expect(view(after(change, 60))).toEqual([12, 0, 1, '1:4 2:4 3:4 4~:0'])
    expect(view(after(change, 65))).toEqual([12, 1, 0, '1:4 2:4 3:4 4:1'])
  })

  it('확인 주기를 바꾸면 마지막 확인에서부터 새 주기로 센다', () => {
    // 마지막 확인은 75초. 5초로 줄이면 다음 걸음에 확인한다
    expect(view(after({ autoscale: { interval: 5 } }))).toEqual([4, 4, 2, '1:4 2:4 3~:0'])
  })

  it('자동 확장을 끄거나 켜면 처음 상태로 다시 맞춘다', () => {
    const off = after({ autoscale: { enabled: false } }, 20)
    expect(view(off)).toEqual([4, 0, 0, '1:4 3~:0'])
    expect(elementOf(readResult(off), 'c').canGrow).toBe(false)
    const on = step(clustered({ autoscale: { min: 6 } }), off)
    expect(view(on)).toEqual([6, 0, 0, '1:4 3~:0 4:2'])
  })

  it('자동 확장을 끈 채 노드 최대를 낮추면 켠 것과 같이 번호가 높은 노드부터 없애고 파드가 자리를 잃는다', () => {
    const off = (max: number) => clustered({ settings: { count: 8 }, autoscale: { enabled: false }, nodes: { max } })
    const changed = step(off(1), run(off(10), ONE_SECOND))
    expect(view(changed)).toEqual([4, 0, 4, '1:4'])
  })

  it('SPEC-008 자동 확장을 꺼도 노드는 방식의 값을 따른다: 부르기까지에 부르고, 뜨는 시간 뒤에 놓이고, 빈 노드를 지우기까지에 사라진다', () => {
    const off = (nodes: Partial<NodeSettings>) =>
      clustered({ settings: { count: 8 }, autoscale: { enabled: false }, nodes: { callInterval: 10, startupTime: 20, emptyWait: 5, ...nodes } })
    const seconds = (value: number) => value * ONE_SECOND
    // 노드 최대 1 이라 넷이 자리 없음. 12초에 노드 최대를 올리면 간격(10초)이 되는 20초에 부른다
    const stuck = run(off({ max: 1 }), seconds(12))
    expect(view(stuck)).toEqual([4, 0, 4, '1:4'])
    const raised = (time: number) => run(off({}), seconds(time - 12), stuck)
    expect(view(raised(19.95))).toEqual([4, 0, 4, '1:4'])
    expect(view(raised(20))).toEqual([4, 0, 4, '1:4 2~:0'])
    expect(view(raised(40))).toEqual([4, 4, 0, '1:4 2:4'])
    expect(view(raised(70))).toEqual([8, 0, 0, '1:4 2:4'])
    // 노드 최소 3 으로 떠 있던 빈 노드는 노드 최소를 내리면 사라진다(빈 지 5초가 넘었다)
    const spare = run(off({ min: 3 }), seconds(10))
    expect(view(spare)).toEqual([8, 0, 0, '1:4 2:4 3:0'])
    expect(view(step(off({}), spare))).toEqual([8, 0, 0, '1:4 2:4'])
  })

  it('제품을 바꾸면 처음 상태다: Lambda 는 클러스터가 없고, 다시 EKS 로 바꾸면 새로 시작한다', () => {
    const lambda: Architecture = { ...clustered(), elements: [source('s', 100_000), compute('c', {}, 'lambda')] }
    const changed = step(lambda, middle)
    expect(elementOf(readResult(changed), 'c')).toMatchObject({ count: 1000, starting: 0, unplaced: null })
    expect(readResult(changed).clusters.size).toBe(0)
    expect(view(step(clustered(), changed))).toEqual([4, 0, 0, '1:4'])
  })
})

describe('SPEC-008 확장 방식 설정 — 도는 중에 방식 바꾸기', () => {
  const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 }
  const AUTOSCALE: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 30, interval: 15, scaleDownWait: 0, startupTime: 30 }

  // 넷이 초당 600 을 받는다: 사용률 기준이면 원하는 수 9, 대기열 기준이면 (쌓인 것 + 처리 중인 것) ÷ 맡을 건수
  function api(autoscale: Partial<AutoscaleSettings> = {}): Architecture {
    return {
      duration: 300,
      regions: seoulOnly({ nodes: NODES }),
      elements: [source('s', 600), compute('c', { ...HUNDRED, count: 4, autoscale: { ...AUTOSCALE, ...autoscale } })],
      connections: [connect('s', 'c', { timeout: 60 })],
    }
  }

  function podsOf(state: SimState) {
    const result = readResult(state)
    const { count, starting, unplaced } = elementOf(result, 'c')
    return [count, starting, unplaced, clusterOf(result).nodes.length]
  }

  it('AC-22 방식을 바꾸면 파드·노드·시각이 그대로 이어지고, 다음 확인부터 새 방식으로 늘린다', () => {
    const before = run(api(), ONE_SECOND * 20)
    expect(podsOf(before)).toEqual([4, 0, 4, 2])
    // 30초의 쌓인 것과 처리 중인 것(40)의 합은 6,000쯤이라 큐 기준의 원하는 수는 6
    const queueBased = api({ method: 'queue', min: 0, perPod: 1100 })
    const switched = step(queueBased, before)
    expect(podsOf(switched)).toEqual([4, 0, 4, 2])
    expect(readResult(switched).time).toBeCloseTo(20 + STEP_SECONDS, 10)

    expect(podsOf(run(queueBased, ONE_SECOND * 10 - 1, before))).toEqual([4, 0, 4, 2])
    expect(podsOf(run(queueBased, ONE_SECOND * 10, before))).toEqual([4, 0, 2, 2])
    // 바꾸지 않았으면 9 까지 는다
    expect(podsOf(run(api(), ONE_SECOND * 10, before))).toEqual([4, 0, 5, 3])
  })

  it('AC-22 새 방식의 파드 최소보다 적으면 바로 만든다', () => {
    const empty = (autoscale: Partial<AutoscaleSettings>): Architecture => {
      const base = api(autoscale)
      return { ...base, elements: base.elements.map((element) => (element.kind === 'compute' ? { ...element, settings: { ...element.settings, count: 0 } } : element)) }
    }
    const resting = createState(empty({ method: 'queue', min: 0 }))
    expect(podsOf(resting)).toEqual([0, 0, 0, 1])
    expect(podsOf(step(empty({ min: 2 }), resting))).toEqual([0, 2, 0, 1])
  })

  it('AC-22 노드 방식의 값을 바꾸면 노드는 그대로 이어지고, 마지막으로 본 때에서부터 새 간격으로 센다', () => {
    const withNodes = (nodes: Partial<NodeSettings>): Architecture => ({ ...api(), regions: seoulOnly({ nodes: { ...NODES, ...nodes } }) })
    // 40초마다 보면 15초에 만든 넷이 40초까지 노드를 부르지 못한다
    const before = run(withNodes({ callInterval: 40 }), ONE_SECOND * 20)
    expect(podsOf(before)).toEqual([4, 0, 4, 1])
    expect(podsOf(run(withNodes({ callInterval: 25 }), ONE_SECOND * 5 - 1, before))).toEqual([4, 0, 4, 1])
    expect(podsOf(run(withNodes({ callInterval: 25 }), ONE_SECOND * 5, before))).toEqual([4, 0, 4, 2])
    // 이미 새 간격이 지났으면 다음 걸음에 본다
    expect(podsOf(step(withNodes({ callInterval: 10 }), before))).toEqual([4, 0, 4, 2])
  })

  it('줄이기 전 기다림을 줄이면 다음 확인부터 짧은 창으로 본다', () => {
    const quiet = (scaleDownWait: number): Architecture => {
      const base = api({ scaleDownWait })
      return { ...base, elements: [source('s', 10), ...base.elements.slice(1)] }
    }
    const before = run(quiet(300), ONE_SECOND * 100)
    expect(podsOf(before)).toEqual([4, 0, 0, 1])
    expect(podsOf(run(quiet(300), ONE_SECOND * 5, before))).toEqual([4, 0, 0, 1])
    expect(podsOf(run(quiet(30), ONE_SECOND * 5, before))).toEqual([1, 0, 0, 1])
  })
})
