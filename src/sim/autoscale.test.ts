// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, ComputeSettings, NodeSettings } from './architecture'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from './methods'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from './products'
import { createState, readResult, step, type SimState } from './step'
import { OLD_LIFECYCLE, clusterOf, compute, connect, db, elementOf, HUNDRED, ONE_SECOND, queue, requestsFor, run, source, ROOMY_CLUSTER } from './testing'

// 확인 주기 1초(20걸음), 뜨는 시간 2초(40걸음). 앞 스펙의 테스트는 늘어나는 차례를 하나씩 보려고
// 하나씩 늘리고 줄이기 전 기다림이 없는 것으로 둔다. 새 기본값(두 배까지·300초)은 아래 SPEC-008 묶음이 본다
const AUTOSCALE: AutoscaleSettings = {
  ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE,
  enabled: true,
  min: 1,
  max: 5,
  targetUtilization: 0.7,
  interval: 1,
  step: 'one',
  scaleDownWait: 0,
  startupTime: 2,
}

// 발생원 → 컴퓨트(파드 하나당 처리 한도 초당 100). 대기열이 버리지 않게 타임아웃은 60초
function scaled(requestsPerSecond: number, settings: Partial<ComputeSettings> = {}, autoscale: Partial<AutoscaleSettings> = {}, cluster = ROOMY_CLUSTER) {
  const architecture: Architecture = {
    duration: 300,
    regions: seoulOnly(cluster),
    elements: [source('s', requestsPerSecond), compute('c', { ...HUNDRED, ...settings, autoscale: { ...AUTOSCALE, ...autoscale } })],
    connections: [connect('s', 'c', { timeout: 60 })],
  }
  return architecture
}

function countAt(state: SimState): number | null {
  return elementOf(readResult(state), 'c').count
}

// 걸음마다 지금 개수를 모은다(처음 상태는 빼고 1걸음부터)
function countsOver(architecture: Architecture, steps: number): (number | null)[] {
  const counts: (number | null)[] = []
  let state = createState(architecture)
  for (let i = 0; i < steps; i += 1) {
    state = step(architecture, state)
    counts.push(countAt(state))
  }
  return counts
}

describe('SPEC-001 흐름 계산 — 자동 확장', () => {
  it('AC-24 사용률이 기준을 넘은 채 확인 주기가 지나야 개수가 하나 는다(뜨는 시간 0)', () => {
    // 초당 150 ÷ 한도 100 = 사용률 1.5. 1초(20걸음)째 확인에서 하나 늘고 뜨는 시간이 0 이라 바로 들어간다
    const architecture = scaled(150, {}, { startupTime: 0 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(1)
    expect(countAt(run(architecture, ONE_SECOND))).toBe(2)
  })

  it('AC-24 사용률이 기준을 조금만 넘어도(가득 차지 않아도) 늘린다', () => {
    // 초당 80 ÷ 한도 100 = 사용률 0.8 > 기준 0.7
    const architecture = scaled(80, {}, { startupTime: 0 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(1)
    expect(countAt(run(architecture, ONE_SECOND))).toBe(2)
  })

  it('AC-24 늘린 것은 뜨는 시간이 지난 뒤부터 처리 한도에 들어간다', () => {
    // 1초째 확인에서 늘리고, 뜨는 시간 2초 뒤(3초째)부터 처리 한도가 초당 200 이 된다
    const architecture = scaled(150)
    const starting = elementOf(readResult(run(architecture, ONE_SECOND * 3 - 1)), 'c')
    expect(starting.count).toBe(1)
    expect(starting.capacity).toBeCloseTo(100, 10)

    const ready = elementOf(readResult(run(architecture, ONE_SECOND * 3)), 'c')
    expect(ready.count).toBe(2)
    expect(ready.capacity).toBeCloseTo(200, 10)
  })

  it('AC-24 뜨는 중인 것이 있어도 원하는 수에 닿지 않았으면 확인 주기마다 하나씩 더 늘린다', () => {
    // 1초·2초째 확인에서 하나씩 늘려 3초·4초째에 들어간다
    const architecture = scaled(150)
    expect(countAt(run(architecture, ONE_SECOND * 4 - 1))).toBe(2)
    expect(countAt(run(architecture, ONE_SECOND * 4))).toBe(3)
  })

  it('AC-25 개수는 최대를 넘지 않는다', () => {
    // 초당 1,000 이면 파드 10 개가 있어야 하지만 최대 3 에서 멈춘다
    const counts = countsOver(scaled(1000, {}, { max: 3, startupTime: 0 }), ONE_SECOND * 10)
    expect(Math.max(...counts.map((count) => count ?? 0))).toBe(3)
    expect(counts.at(-1)).toBe(3)
  })

  it('AC-25 뜨는 중인 것도 최대에 센다', () => {
    // 최대 2: 1초째에 하나 늘려 뜨는 중이면 2초째 확인에서는 더 늘리지 않는다
    const counts = countsOver(scaled(1000, {}, { max: 2 }), ONE_SECOND * 10)
    expect(counts.at(-1)).toBe(2)
    expect(counts.every((count) => count !== null && count <= 2)).toBe(true)
  })

  it('AC-25 사용률이 기준보다 낮으면 확인에서 원하는 수까지 줄고(바로 반영), 최소 아래로 내려가지 않는다', () => {
    // 초당 10 ÷ 한도 400 = 사용률 0.025. 원하는 수는 1 이지만 최소가 2 다
    const architecture = scaled(10, { count: 4 }, { min: 2 })
    expect(countAt(run(architecture, ONE_SECOND - 1))).toBe(4)
    const reduced = elementOf(readResult(run(architecture, ONE_SECOND)), 'c')
    expect(reduced.count).toBe(2)
    expect(reduced.capacity).toBeCloseTo(200, 10)
    const counts = countsOver(architecture, ONE_SECOND * 10)
    expect(Math.min(...counts.map((count) => count ?? 0))).toBe(2)
    expect(counts.at(-1)).toBe(2)
  })

  it('AC-25 사용률이 기준보다 낮아도 원하는 수가 지금 수와 같으면 개수가 그대로다', () => {
    // 초당 120 ÷ 한도 200 = 사용률 0.6. 올림(2 × 0.6 ÷ 0.7) = 2
    const counts = countsOver(scaled(120, { count: 2 }), ONE_SECOND * 10)
    expect(counts.every((count) => count === 2)).toBe(true)
  })

  it('처음 개수는 설정값의 개수를 최소·최대 안으로 맞춘 것이다', () => {
    expect(countAt(createState(scaled(10, { count: 40 }, { max: 30 })))).toBe(30)
    expect(countAt(createState(scaled(10, { count: 1 }, { min: 2 })))).toBe(2)
    expect(countAt(createState(scaled(10, { count: 3 })))).toBe(3)
  })

  it('SPEC-005 결과에 뜨는 중인 개수가 있다: 늘리면 1, 뜨는 시간이 지나면 지금 개수로 옮겨 간다', () => {
    const startingAt = (state: SimState) => elementOf(readResult(state), 'c').starting
    // 확인 1초마다, 뜨는 시간 2초. 3초째에 첫째가 들어가고 셋째가 뜨기 시작한다
    const architecture = scaled(1000)
    expect(startingAt(createState(architecture))).toBe(0)
    expect(startingAt(run(architecture, ONE_SECOND))).toBe(1)
    expect(startingAt(run(architecture, ONE_SECOND * 2))).toBe(2)
    const third = run(architecture, ONE_SECOND * 3)
    expect([countAt(third), startingAt(third)]).toEqual([2, 2])
  })

  it('SPEC-005 뜨는 중인 개수는 자동 확장이 꺼진 컴퓨트면 0, 컴퓨트가 아니면 null 이다', () => {
    const result = readResult(run(scaled(1000, {}, { enabled: false }), ONE_SECOND * 5))
    expect(elementOf(result, 'c').starting).toBe(0)
    expect(elementOf(result, 's').starting).toBeNull()
  })

  it('줄일 때는 뜨는 중인 것부터 없앤다', () => {
    // 1초째에 하나 늘려 뜨는 중(3초째에 들어갈 것). 그 사이 트래픽이 초당 10 으로 내려가 2초째 확인에서 줄인다
    // 뜨는 중인 것을 없애므로 지금 개수는 1 그대로이고, 3초째에도 늘지 않는다
    const busy = scaled(150)
    const quiet = scaled(10)
    const scaledUp = run(busy, ONE_SECOND + 1)
    expect(countAt(scaledUp)).toBe(1)
    const counts: (number | null)[] = []
    let state = scaledUp
    for (let i = 0; i < ONE_SECOND * 4; i += 1) {
      state = step(quiet, state)
      counts.push(countAt(state))
    }
    expect(counts.every((count) => count === 1)).toBe(true)
  })

  it('확인 주기와 뜨는 시간이 걸음 크기의 배수가 아니면 걸음 수를 올림한다', () => {
    // 0.12초 ÷ 0.05초 = 2.4 → 3걸음. 3걸음째 확인에서 늘리고 3걸음 뒤(6걸음째)에 들어간다
    const architecture = scaled(150, {}, { interval: 0.12, startupTime: 0.12 })
    expect(countAt(run(architecture, 5))).toBe(1)
    expect(countAt(run(architecture, 6))).toBe(2)
  })

  it('자동 확장이 꺼져 있으면 개수는 설정값 그대로다', () => {
    const counts = countsOver(scaled(1000, { count: 1 }, { enabled: false }), ONE_SECOND * 10)
    expect(counts.every((count) => count === 1)).toBe(true)
  })

  it('자동 확장이 없는 제품(Lambda)은 개수가 설정값 그대로다', () => {
    const architecture: Architecture = {
      duration: 300,
      regions: seoulOnly(ROOMY_CLUSTER),
      elements: [source('s', 1000), compute('w', { count: 30, concurrency: 1, workTime: 0.2 }, 'lambda')],
      connections: [connect('s', 'w', { timeout: 60 })],
    }
    expect(elementOf(readResult(run(architecture, ONE_SECOND * 60)), 'w').count).toBe(30)
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 파드와 노드의 계산', () => {
  // 부르기까지 1초는 확인 주기 15초와 늘 겹쳐, 자리 없는 파드가 생긴 걸음에 부른다. 빈 노드는 이 스펙의 30초로 둔다
  const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60, emptyWait: 30 }
  // 제품 기본값과 같은 시간: 확인 15초, 파드가 뜨는 시간 30초
  const DEFAULTS = { max: 30, interval: 15, startupTime: 30 }
  const BUSY = 100_000

  function clustered(
    requestsPerSecond: number,
    settings: Partial<ComputeSettings> = {},
    autoscale: Partial<AutoscaleSettings> = {},
    nodes: Partial<NodeSettings> = {},
  ): Architecture {
    return scaled(requestsPerSecond, settings, { ...DEFAULTS, ...autoscale }, { nodes: { ...NODES, ...nodes } })
  }

  const seconds = (value: number) => value * ONE_SECOND
  const at = (architecture: Architecture, time: number, from?: SimState) => run(architecture, seconds(time), from)

  // [도는 중, 뜨는 중, 자리 없음, 노드(뜨는 중이면 ~)]
  function view(state: SimState) {
    const result = readResult(state)
    const { count, starting, unplaced } = elementOf(result, 'c')
    return [count, starting, unplaced, clusterOf(result).nodes.map(({ number, up, pods }) => `${number}${up ? '' : '~'}:${pods.length}`).join(' ')]
  }

  it('AC-2 처음에는 파드가 모두 도는 중이고 노드는 다 들어갈 만큼이다. 자동 확장을 꺼도 같고, 저절로 바뀌지 않는다', () => {
    expect(view(createState(clustered(BUSY, { count: 6 })))).toEqual([6, 0, 0, '1:4 2:2'])
    const off = clustered(BUSY, { count: 6 }, { enabled: false }, { min: 3 })
    expect(view(createState(off))).toEqual([6, 0, 0, '1:4 2:2 3:0'])
    expect(view(at(off, 60))).toEqual([6, 0, 0, '1:4 2:2 3:0'])
  })

  it('AC-3 처음에 자리가 없는 파드는 처리 한도에 들지 않는다', () => {
    const result = elementOf(readResult(at(clustered(BUSY, { count: 11 }, { enabled: false }, { max: 2 }), 1)), 'c')
    expect(result).toMatchObject({ count: 8, unplaced: 3 })
    expect(result.capacity).toBeCloseTo(800, 10)
  })

  it('AC-4 빈자리가 있으면 새 파드가 바로 놓이고 파드가 뜨는 시간 뒤에 처리 한도에 든다', () => {
    const architecture = clustered(BUSY, { count: 3 }, { max: 4 })
    expect(view(at(architecture, 15))).toEqual([3, 1, 0, '1:4'])
    const before = run(architecture, seconds(45) - 1)
    expect(view(before)).toEqual([3, 1, 0, '1:4'])
    expect(elementOf(readResult(step(architecture, before)), 'c').capacity).toBeCloseTo(400, 10)
  })

  it('AC-5 빈자리가 없으면 자리 없음이고 그 걸음에 노드가 뜨기 시작한다. 노드가 뜬 걸음에 놓이고 만든 지 90초 뒤에 처리 한도에 든다', () => {
    const architecture = clustered(BUSY, { count: 4 }, { max: 5 })
    expect(view(run(architecture, seconds(15) - 1))).toEqual([4, 0, 0, '1:4'])
    expect(view(at(architecture, 15))).toEqual([4, 0, 1, '1:4 2~:0'])
    expect(view(run(architecture, seconds(75) - 1))).toEqual([4, 0, 1, '1:4 2~:0'])
    expect(view(at(architecture, 75))).toEqual([4, 1, 0, '1:4 2:1'])
    const before = run(architecture, seconds(105) - 1)
    expect(elementOf(readResult(before), 'c').capacity).toBeCloseTo(400, 10)
    expect(elementOf(readResult(step(architecture, before)), 'c').capacity).toBeCloseTo(500, 10)
  })

  it('노드를 기다리는 동안 쌓인 파드가 노드가 뜨면 한꺼번에 놓인다. 뜨는 중인 노드에 다 들어가면 노드를 더 띄우지 않는다(AC-6)', () => {
    const architecture = clustered(BUSY, { count: 4 })
    expect(view(at(architecture, 60))).toEqual([4, 0, 4, '1:4 2~:0'])
    // 다섯째는 1:15 에 만든다. 그 걸음에 넷이 놓여 하나만 남고 노드 3 이 뜨기 시작한다
    expect(view(at(architecture, 75))).toEqual([4, 4, 1, '1:4 2:4 3~:0'])
    expect(view(at(architecture, 105))).toEqual([8, 0, 3, '1:4 2:4 3~:0'])
  })

  it('노드가 뜨는 시간이 0 이면 자리 없음이 생긴 걸음에 노드가 뜨고 파드가 놓인다', () => {
    const architecture = clustered(BUSY, { count: 4 }, {}, { startupTime: 0 })
    expect(view(at(architecture, 15))).toEqual([4, 1, 0, '1:4 2:1'])
  })

  it('노드 하나에 파드 하나만 들어가면 파드마다 노드를 기다린다', () => {
    expect(view(at(clustered(BUSY, { count: 2, requests: requestsFor(1) }), 30))).toEqual([2, 0, 2, '1:1 2:1 3~:0 4~:0'])
  })

  it('AC-7 파드 최대에는 뜨는 중·자리 없는 파드도 센다', () => {
    const architecture = clustered(BUSY, { count: 3 }, { max: 5 })
    // 15초에 넷째(뜨는 중), 30초에 다섯째(자리 없음). 45초에는 만들지 않는다
    expect(view(at(architecture, 30))).toEqual([3, 1, 1, '1:4 2~:0'])
    expect(view(at(architecture, 74))).toEqual([4, 0, 1, '1:4 2~:0'])
  })

  it('AC-8 줄일 때 자리 없는 파드가 도는 중인 파드보다 먼저 없어지고, 기다리던 파드가 없어져도 노드는 끝까지 뜬다', () => {
    // 넷이면 되는 트래픽(초당 240, 사용률 0.6)
    const quiet = clustered(240, { count: 4 }, {}, { startupTime: 60 })
    const waiting = at(clustered(BUSY, { count: 4 }), 15)
    expect(view(waiting)).toEqual([4, 0, 1, '1:4 2~:0'])
    // 대기열이 비어야 사용률이 내려간다. 밀린 것이 없는 상태에서 이어 가도록 타임아웃을 0.1초로 둔다
    const drained: Architecture = { ...quiet, connections: [connect('s', 'c', { timeout: 0.1 })] }
    const reduced = at(drained, 15, waiting)
    expect(view(reduced)).toEqual([4, 0, 0, '1:4 2~:0'])
    // 75초에 뜨고, 비어 있는 채 30초(105초)면 사라진다
    expect(view(at(drained, 45, reduced))).toEqual([4, 0, 0, '1:4 2:0'])
    expect(view(run(drained, seconds(75) - 1, reduced))).toEqual([4, 0, 0, '1:4 2:0'])
    expect(view(at(drained, 75, reduced))).toEqual([4, 0, 0, '1:4'])
  })

  it('AC-9 노드 최소가 필요한 수보다 많으면 빈 노드가 남아 있고, 30초가 지나도 노드 최소 아래로 줄지 않는다', () => {
    expect(view(at(clustered(50, { count: 1 }, {}, { min: 3 }), 60))).toEqual([1, 0, 0, '1:1 2:0 3:0'])
  })

  it('사용률이 없으면(처리 한도 없음) 늘리지도 줄이지도 않는다', () => {
    expect(view(at(clustered(BUSY, { count: 4, workTime: 0 }), 60))).toEqual([4, 0, 0, '1:4'])
  })

  it('SPEC-010 EKS 컴퓨트가 둘이면 같은 노드를 나눠 쓴다: 앞 스펙까지는 저마다 제 노드를 가졌다', () => {
    const first = clustered(BUSY, { count: 4 })
    const architecture: Architecture = {
      ...first,
      elements: [...first.elements, source('s2', 1), compute('d', { ...HUNDRED, count: 2 })],
      connections: [...first.connections, connect('s2', 'd')],
    }
    const result = readResult(at(architecture, 15))
    // 파드 여섯이 노드 둘에서 시작한다. 15초에 c 가 만든 하나는 새 노드가 아니라 d 옆의 빈자리에 놓인다
    expect(elementOf(result, 'c')).toMatchObject({ count: 4, starting: 1, unplaced: 0 })
    expect(elementOf(result, 'd')).toMatchObject({ count: 2, starting: 0, unplaced: 0 })
    expect(clusterOf(result).nodes.map(({ pods }) => pods.map(({ deployment }) => deployment).join(''))).toEqual(['cccc', 'ddc'])
  })

  it('큐 뒤의 EKS 도 같은 규칙으로 파드와 노드가 는다', () => {
    const base = clustered(BUSY, { count: 4 })
    const architecture: Architecture = {
      ...base,
      elements: [...base.elements, compute('w', { count: 1, concurrency: 1000, workTime: 0.01 }, 'lambda'), queue('q')],
      connections: [connect('s', 'w'), connect('w', 'q'), connect('q', 'c')],
    }
    // 꺼낸 양 ÷ 처리 한도는 100% 에서 멈추므로 원하는 수가 올림(4 ÷ 0.7) = 6 이다. 둘을 만들어 노드 2 를 기다린다
    expect(view(at(architecture, 74))).toEqual([4, 0, 2, '1:4 2~:0'])
    expect(view(at(architecture, 75))).toEqual([4, 2, 0, '1:4 2:2'])
  })

  it('AC-12 EKS 가 아닌 요소(Lambda 포함)는 자리 없는 수가 없다(null)', () => {
    const base = clustered(BUSY)
    const result = readResult(createState({ ...base, elements: [...base.elements, compute('w', {}, 'lambda'), queue('q'), db('d')] }))
    expect(['s', 'w', 'q', 'd'].map((id) => elementOf(result, id).unplaced)).toEqual([null, null, null, null])
    expect(elementOf(result, 'w')).toMatchObject({ count: 1000, starting: 0 })
  })

  it('모습이 바뀌지 않은 걸음에는 앞 걸음과 같은 객체를 준다', () => {
    const changesOver = (architecture: Architecture, time: number) => {
      let state = createState(architecture)
      let last = clusterOf(readResult(state))
      const changes: number[] = []
      for (let i = 1; i <= seconds(time); i += 1) {
        state = step(architecture, state)
        const cluster = clusterOf(readResult(state))
        if (cluster !== last) changes.push(i / ONE_SECOND)
        last = cluster
      }
      return changes
    }
    // 15초 만듦(빈자리) · 30초 자리 없음 · 45초 넷째가 도는 중. 파드 최대라 그 뒤는 90초에 노드, 120초에 다섯째
    expect(changesOver(clustered(BUSY, { count: 3 }, { max: 5 }), 130)).toEqual([15, 30, 45, 90, 120])
    expect(changesOver(clustered(BUSY, { count: 3 }, { enabled: false }), 60)).toEqual([])
  })
})

describe('SPEC-008 확장 방식 설정 — 파드 확장의 계산', () => {
  // 확인 1초마다, 파드가 바로 뜨고 자리는 넉넉하다(노드 하나에 넷, 노드 최대 100): 파드 수의 규칙만 본다
  const ROOMY: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 100, startupTime: 0 }
  const POD_RULES: Partial<AutoscaleSettings> = { max: 100, step: 'double', scaleDownWait: 0, startupTime: 0 }

  // 파드 하나가 초당 100. count 개로 시작한다
  function pods(requestsPerSecond: number, count: number, autoscale: Partial<AutoscaleSettings> = {}, nodes: Partial<NodeSettings> = {}): Architecture {
    return scaled(requestsPerSecond, { count }, { ...POD_RULES, ...autoscale }, { nodes: { ...ROOMY, ...nodes } })
  }

  // 만들어 둔 파드 수(도는 중 + 뜨는 중 + 자리 없음)
  function totalOf(state: SimState, id = 'c'): number {
    const { count, starting, unplaced } = elementOf(readResult(state), id)
    return (count ?? 0) + (starting ?? 0) + (unplaced ?? 0)
  }

  const after = (architecture: Architecture, checks: number, from?: SimState) => run(architecture, checks * ONE_SECOND, from)

  // 확인(1초)마다의 파드 수
  function totalsAt(architecture: Architecture, checks: number, from: SimState = createState(architecture)): number[] {
    let state = from
    return Array.from({ length: checks }, () => {
      state = after(architecture, 1, state)
      return totalOf(state)
    })
  }

  describe('사용률 기준', () => {
    it.each([
      // [초당, 처음 파드 수, 원하는 수]
      [1000, 8, 15], // 1.25 → 올림(8 × 1.25 ÷ 0.7) = 올림(14.3)
      [900, 10, 13], // 0.9 → 올림(12.86)
      [500, 10, 8], // 0.5 → 올림(7.14)
      [210, 1, 3], // 2.1 → 꼭 3. 나누기 오차(3.0000000000000004)로 4 가 되지 않는다
      [100, 10, 2], // 0.1 → 올림(1.43)
    ])('AC-1 원하는 수가 올림(도는 중 × 사용률 ÷ 기준 사용률)이다: 초당 %i, 파드 %i → %i', (requests, count, desired) => {
      expect(totalOf(run(pods(requests, count), ONE_SECOND - 1))).toBe(count)
      expect(totalOf(after(pods(requests, count), 1))).toBe(desired)
    })

    it('AC-1 사용률이 기준의 ±10% 안이면(63%~77%, 경계 포함) 파드 수가 바뀌지 않고, 밖이면 바뀐다', () => {
      for (const requests of [630, 650, 700, 750, 770]) expect(totalsAt(pods(requests, 10), 3), `${requests}`).toEqual([10, 10, 10])
      expect(totalOf(after(pods(775, 10), 1))).toBe(12)
      expect(totalOf(after(pods(625, 10), 1))).toBe(9)
    })

    it('도는 중인 파드가 없으면 사용률을 잴 곳이 없어 지금 수 그대로다', () => {
      // 큐 기준으로 0개이던 것을 사용률 기준·파드 최소 3 으로 바꿔 셋을 만들고(60초 동안 뜨는 중), 최소를 1 로 내린다
      const slow = { startupTime: 60 }
      const resting = createState(pods(0, 0, { method: 'queue', min: 0, ...slow }))
      const starting = after(pods(1000, 0, { min: 3, ...slow }), 1, resting)
      expect([totalOf(resting), totalOf(starting)]).toEqual([0, 3])
      expect(totalsAt(pods(1000, 0, { min: 1, ...slow }), 3, starting)).toEqual([3, 3, 3])
    })
  })

  describe('한 번에 늘리기', () => {
    it('AC-2 "두 배까지"는 확인 한 번에 지금 있는 수 또는 4 가운데 큰 쪽까지만 늘린다', () => {
      // 원하는 수는 파드 최대(100)에 닿는다
      expect(totalsAt(pods(100_000, 3, { startupTime: 60 }), 4)).toEqual([7, 14, 28, 56])
      expect(totalOf(after(pods(100_000, 10), 1))).toBe(20)
      expect(totalOf(after(pods(100_000, 1), 1))).toBe(5)
    })

    it('AC-2 "하나씩"은 확인 한 번에 하나만 늘린다', () => {
      expect(totalsAt(pods(100_000, 10, { step: 'one' }), 3)).toEqual([11, 12, 13])
    })

    it('AC-2 어느 쪽이든 파드 최대를 넘지 않는다', () => {
      expect(totalsAt(pods(100_000, 10, { max: 15 }), 3)).toEqual([15, 15, 15])
      expect(totalsAt(pods(100_000, 10, { max: 11, step: 'one' }), 3)).toEqual([11, 11, 11])
    })

    it('AC-3 뜨는 중·자리 없는 파드를 이미 만든 것으로 세어, 원하는 수만큼 만들었으면 더 만들지 않는다', () => {
      // 초당 600 ÷ 300 = 2 → 올림(3 × 2 ÷ 0.7) = 9. 3 → 7 → 9
      const starting = pods(600, 3, { startupTime: 60 })
      expect(totalsAt(starting, 5)).toEqual([7, 9, 9, 9, 9])
      expect(elementOf(readResult(after(starting, 5)), 'c')).toMatchObject({ count: 3, starting: 6 })
      // 노드가 하나뿐이라 나머지는 자리 없음
      const unplaced = pods(600, 3, { startupTime: 60 }, { max: 1 })
      expect(totalsAt(unplaced, 5)).toEqual([7, 9, 9, 9, 9])
      expect(elementOf(readResult(after(unplaced, 5)), 'c')).toMatchObject({ count: 3, starting: 1, unplaced: 5 })
    })
  })

  describe('줄이기 전 기다림', () => {
    it('AC-4 줄이기 전 기다림이 지나기 전에는 줄지 않고, 지나면 원하는 수까지 한 번에 준다', () => {
      // 초당 700 이면 10 그대로, 100 으로 내리면 원하는 수 2. 내리기 전 마지막 확인이 3초라 13초에 준다
      const settings = { scaleDownWait: 10 }
      const busy = after(pods(700, 10, settings), 3)
      expect(totalsAt(pods(100, 10, settings), 11, busy)).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 2, 2])
    })

    it('AC-4 그동안의 원하는 수 가운데 가장 큰 값까지만 준다', () => {
      // 3초까지 10, 4~5초에 원하는 수 6(초당 400), 그 뒤 2(초당 100)
      const settings = { scaleDownWait: 10 }
      const middle = after(pods(400, 10, settings), 2, after(pods(700, 10, settings), 3))
      // 13초에 10 이 창 밖으로 나가 6 까지, 15초에 6 도 나가 2 까지
      expect(totalsAt(pods(100, 10, settings), 11, middle)).toEqual([10, 10, 10, 10, 10, 10, 10, 6, 6, 2, 2])
    })

    it('AC-4 처음부터 트래픽이 적어도 시작하고 줄이기 전 기다림이 지나야 준다', () => {
      expect(totalsAt(pods(100, 10, { scaleDownWait: 5 }), 6)).toEqual([10, 10, 10, 10, 2, 2])
    })

    it('AC-4 0 이면 다음 확인에 바로 주고, 파드 최소 아래로는 줄지 않는다', () => {
      const busy = after(pods(700, 10), 3)
      expect(totalOf(after(pods(100, 10), 1, busy))).toBe(2)
      expect(totalsAt(pods(100, 10, { min: 6 }), 3, busy)).toEqual([6, 6, 6])
    })

    it('늘리는 것은 기다리지 않는다', () => {
      expect(totalOf(after(pods(900, 10, { scaleDownWait: 300 }), 1))).toBe(13)
    })
  })

  describe('큐에 쌓인 것 기준', () => {
    const KEDA: Partial<AutoscaleSettings> = { method: 'queue', min: 0, perPod: 5, wakeInterval: 3 }

    // 사용자 → 받는 곳(Lambda) → 큐 → 워커(EKS). 워커의 파드 하나가 초당 10
    function worker(
      requestsPerSecond: number,
      count: number,
      autoscale: Partial<AutoscaleSettings> = {},
      pod: Pick<ComputeSettings, 'concurrency' | 'workTime'> = { concurrency: 1, workTime: 0.1 },
    ): Architecture {
      const settings = { ...pod, count, autoscale: { ...AUTOSCALE, ...POD_RULES, ...KEDA, ...autoscale } }
      return {
        duration: 300,
        regions: seoulOnly({ nodes: ROOMY }),
        elements: [source('s', requestsPerSecond), compute('in', { count: 1000, concurrency: 1, workTime: 0.01 }, 'lambda'), queue('q'), compute('c', settings)],
        connections: [connect('s', 'in'), connect('in', 'q'), connect('q', 'c')],
      }
    }

    const storedIn = (state: SimState, id = 'q') => readResult(state).queues.get(id)?.stored ?? 0

    it('AC-5 원하는 수가 올림((쌓인 건수 + 처리 중인 건수) ÷ 파드 하나가 맡을 건수)이다', () => {
      // 초당 40 이 들어오고 둘이 20 을 꺼내 1초 앞 걸음에 19건쯤 쌓인다. 처리 중인 것은 20 × 0.1초 = 2건
      const architecture = worker(40, 2, { max: 100 })
      const before = run(architecture, ONE_SECOND - 1)
      expect(storedIn(before)).toBeCloseTo(19, 5)
      expect(totalOf(step(architecture, before))).toBe(Math.ceil((19 + 2) / 5))
      expect(totalOf(after(worker(40, 2, { perPod: 20 }), 1))).toBe(Math.ceil((19 + 2) / 20))
      // 사용률(100%)은 보지 않는다: 맡을 건수가 넉넉하면 하나로 준다
      expect(totalOf(after(worker(40, 2, { perPod: 100 }), 1))).toBe(1)
    })

    it('AC-5 쌓인 것이 없어도 처리 중인 건수만큼 파드를 둔다. 뒤 요소를 기다리는 시간도 처리 중이다', () => {
      // 초당 40 을 열이 다 받아 큐가 비어 있다. 처리 중인 것은 40 × 0.1초 = 4건
      const keeping = worker(40, 10, { perPod: 1 })
      expect(storedIn(run(keeping, ONE_SECOND - 1))).toBe(0)
      expect(totalsAt(keeping, 5)).toEqual([4, 4, 4, 4, 4])
      // 한 건이 DB 를 0.1초 더 기다리면 40 × 0.2초 = 8건
      const waiting: Architecture = {
        ...keeping,
        elements: [...keeping.elements, db('d', { concurrency: 100, workTime: 0.1 })],
        connections: [...keeping.connections, connect('c', 'd')],
      }
      expect(totalsAt(waiting, 5)).toEqual([8, 8, 8, 8, 8])
    })

    it('AC-5 대기열을 다 비운 걸음에는 들어온 양이 아니라 처리한 양으로 센다', () => {
      // 열이 초당 1,000 까지 처리한다. 초당 1,040 이 들어와 한 걸음에 2건씩 18걸음에 36건이 밀린 뒤 끊긴다
      const settings = { ...KEDA, perPod: 10 }
      const quiet = pods(0, 10, settings)
      const before = step(quiet, run(pods(1040, 10, settings), ONE_SECOND - 2))
      // 들어온 것은 0(사용률 0)이지만 밀린 36건을 한 걸음에 내보냈다: 초당 720 × 0.1초 = 72건
      expect(elementOf(readResult(before), 'c')).toMatchObject({ incoming: 0, utilization: 0, queue: 0, outgoing: expect.closeTo(720, 5) })
      expect(totalOf(step(quiet, before))).toBe(8)
    })

    it('AC-5 큐 여럿에서 꺼내면 쌓인 것을 더한다', () => {
      const one = worker(40, 2, { perPod: 20 })
      const both: Architecture = {
        ...one,
        elements: [...one.elements, queue('q2')],
        connections: [...one.connections, connect('in', 'q2'), connect('q2', 'c')],
      }
      // 큐마다 38 씩 넣었고, 먼저 이은 q 에서만 19 를 꺼냈다: 19 + 38 = 57
      const before = run(both, ONE_SECOND - 1)
      expect([storedIn(before), storedIn(before, 'q2')]).toEqual([expect.closeTo(19, 5), expect.closeTo(38, 5)])
      // 처리 중인 2 를 더해 59
      expect(totalOf(step(both, before))).toBe(3)
    })

    it('AC-5 꺼내 오는 큐가 없으면 이 컴퓨트의 대기열만 보고, 둘 다 있으면 더한다', () => {
      // 초당 150 을 하나가 100 씩: 19걸음에 대기열 47.5, 처리 중인 것 10
      const direct = pods(150, 1, { ...KEDA, perPod: 20 })
      expect(elementOf(readResult(run(direct, ONE_SECOND - 1)), 'c').queue).toBeCloseTo(47.5, 5)
      expect(totalOf(after(direct, 1))).toBe(3)

      const queued = worker(40, 2, { perPod: 20 })
      const mixed: Architecture = {
        ...queued,
        elements: [...queued.elements, source('s2', 40)],
        connections: [...queued.connections, connect('s2', 'c', { timeout: 60 })],
      }
      const before = run(mixed, ONE_SECOND - 1)
      // 호출을 먼저 처리해 큐에서는 꺼내지 못한다: 큐 38 + 대기열 19 + 처리 중 2
      expect([storedIn(before), elementOf(readResult(before), 'c').queue]).toEqual([expect.closeTo(38, 5), expect.closeTo(19, 5)])
      expect(totalOf(step(mixed, before))).toBe(3)
    })

    it('AC-6 파드 최소 0 에서 쌓인 것이 0 인 채로 줄이기 전 기다림이 지나면 0개가 되고, 값이 깨지지 않는다', () => {
      const quiet = worker(0, 4, { scaleDownWait: 5 })
      expect(totalsAt(quiet, 7)).toEqual([4, 4, 4, 4, 0, 0, 0])
      const result = readResult(after(quiet, 7))
      expect(elementOf(result, 'c')).toMatchObject({
        count: 0,
        starting: 0,
        capacity: 0,
        utilization: 0,
        queue: 0,
        failureRate: 0,
        status: 'ok',
        unplaced: 0,
      })
      expect(clusterOf(result)).toMatchObject({ pending: [], nodes: [{ number: 1, up: true, pods: [] }] })
      expect(elementOf(result, 'c').responseTime).toBeCloseTo(0.1, 10)
      // 파드 최소가 1 이면 하나가 남는다
      expect(totalsAt(worker(0, 4, { min: 1, scaleDownWait: 5 }), 6)).toEqual([4, 4, 4, 4, 1, 1])
    })

    // 초당 100 을 파드 셋(하나가 초당 100)이 받는 워커. 확장 값은 방식의 기본값(확인 15초, 맡을 건수 5, 기다림 300초)이다
    const steady = (requestsPerSecond: number) =>
      worker(requestsPerSecond, 3, { ...POD_METHOD_DEFAULTS.queue.values, startupTime: 30 }, { concurrency: 8, workTime: 0.08 })

    it('AC-6 일을 받는 동안에는 큐가 비어 있어도 0개로 줄지 않고, 파드 수가 한 값에 머문다', () => {
      // 처리 중인 것 8건 → 원하는 수 2. 처음 파드 수가 창에서 나가는 5:00 에 2 가 되고, 20분까지 그대로다
      const counts = countsOver(steady(100), 1200 * ONE_SECOND)
      const changes = counts.flatMap((count, i) => (i > 0 && count !== counts[i - 1] ? [[(i + 1) / ONE_SECOND, count]] : []))
      expect(changes).toEqual([[300, 2]])
      expect(storedIn(run(steady(100), 1200 * ONE_SECOND))).toBe(0)
    })

    it('AC-6 들어오는 것이 끊기고 일이 끝나면 줄이기 전 기다림 뒤에 0개가 된다', () => {
      // 6:00 에 끊긴다. 그 확인은 앞 걸음의 처리 중인 것을 보아 2 이고, 300초 뒤 11:00 에 창 밖으로 나간다
      const busy = run(steady(100), 360 * ONE_SECOND - 1)
      const before = run(steady(0), 300 * ONE_SECOND, busy)
      expect(totalOf(before)).toBe(2)
      expect(totalOf(step(steady(0), before))).toBe(0)
    })

    it('AC-7 0개일 때 쌓이면 확인 주기가 아니라 깨우는 주기에 하나를 만들고, 뜨는 시간 뒤부터 처리하며, 그 뒤로는 확인 주기마다 늘린다', () => {
      // 확인 1초, 깨우기 3초, 파드가 뜨는 시간 2초. 초당 40 이 들어온다
      const architecture = worker(40, 0, { startupTime: 2 })
      expect(totalOf(createState(architecture))).toBe(0)
      const totals = totalsAt(architecture, 6)
      expect(totals.slice(0, 3)).toEqual([0, 0, 1])
      // 4초: 쌓인 것 160 → 두 배까지(1 → 5), 5초: 10, 6초: 20
      expect(totals.slice(3)).toEqual([5, 10, 20])

      const waiting = elementOf(readResult(run(architecture, ONE_SECOND * 5 - 1)), 'c')
      expect(waiting).toMatchObject({ count: 0, outgoing: 0 })
      const awake = elementOf(readResult(run(architecture, ONE_SECOND * 5)), 'c')
      expect(awake.count).toBe(1)
      expect(awake.outgoing).toBeCloseTo(10, 5)
    })

    it('AC-7 "두 배까지"라도 0개에서 깨울 때는 하나이고, 쌓인 것이 없으면 깨우지 않는다', () => {
      expect(totalOf(after(worker(4000, 0), 3))).toBe(1)
      expect(totalsAt(worker(0, 0), 10)).toEqual(Array.from({ length: 10 }, () => 0))
    })

    it('AC-7 호출을 받는 컴퓨트가 0개이면 대기열에 서지 못하고 버려지는 것이 있을 때 깨어나고, 뜨는 동안 다시 0개가 되지 않는다', () => {
      const direct = pods(50, 0, { ...KEDA, startupTime: 5 })
      const resting = elementOf(readResult(after(direct, 1)), 'c')
      expect(resting).toMatchObject({ capacity: 0, utilization: 1, queue: 0, failureRate: 1, status: 'down' })
      expect(totalsAt(direct, 7)).toEqual([0, 0, 1, 1, 1, 1, 1])
      expect(elementOf(readResult(after(direct, 8)), 'c')).toMatchObject({ count: 1, failureRate: 0 })
    })
  })
})

describe('SPEC-008 확장 방식 설정 — 노드 확장의 계산', () => {
  const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60 }
  // 파드는 제품 기본값과 같은 시간(확인 15초, 뜨는 시간 30초)으로 두 배까지 는다
  const PODS: Partial<AutoscaleSettings> = { max: 30, interval: 15, step: 'double', scaleDownWait: 0, startupTime: 30 }

  function clustered(requestsPerSecond: number, count: number, nodes: Partial<NodeSettings>, autoscale: Partial<AutoscaleSettings> = {}): Architecture {
    return scaled(requestsPerSecond, { count }, { ...PODS, ...autoscale }, { nodes: { ...NODES, ...nodes } })
  }

  const at = (architecture: Architecture, seconds: number, from?: SimState) => run(architecture, seconds * ONE_SECOND, from)
  const justBefore = (architecture: Architecture, seconds: number) => run(architecture, seconds * ONE_SECOND - 1)

  // [자리 없음, 뜬 노드, 뜨는 중인 노드]
  function nodesOf(state: SimState): number[] {
    const result = readResult(state)
    const { nodes } = clusterOf(result)
    const up = nodes.filter((node) => node.up).length
    return [elementOf(result, 'c').unplaced ?? 0, up, nodes.length - up]
  }

  describe('부르기까지', () => {
    it('AC-10 자리 없는 파드가 생겨도 간격이 되어야 부르고, 그때 그동안 모인 파드가 다 들어갈 만큼을 한 번에 부른다', () => {
      // 파드 4 → 15초에 8, 30초에 16. 노드 하나가 가득 차 있어 열둘이 자리 없음. 40초마다 본다
      const architecture = clustered(100_000, 4, { callInterval: 40 }, { max: 16 })
      expect(nodesOf(at(architecture, 15))).toEqual([4, 1, 0])
      expect(nodesOf(at(architecture, 30))).toEqual([12, 1, 0])
      expect(nodesOf(justBefore(architecture, 40))).toEqual([12, 1, 0])
      expect(nodesOf(at(architecture, 40))).toEqual([12, 1, 3])
      // 다 들어갈 만큼 불렀으므로 다음 간격에는 더 부르지 않는다
      expect(nodesOf(at(architecture, 80))).toEqual([12, 1, 3])
      expect(nodesOf(at(architecture, 100))).toEqual([0, 4, 0])
    })

    it('AC-10 노드 최대까지만 부른다', () => {
      const architecture = clustered(100_000, 4, { callInterval: 40, max: 3 }, { max: 16 })
      expect(nodesOf(at(architecture, 40))).toEqual([12, 1, 2])
      expect(nodesOf(at(architecture, 200))).toEqual([4, 3, 0])
    })

    it('간격은 자리 없는 파드가 생긴 때가 아니라 처음부터 이어 센다: 10초마다면 15초에 생긴 파드는 20초에 부른다', () => {
      const architecture = clustered(100_000, 4, { callInterval: 10 }, { max: 8 })
      expect(nodesOf(justBefore(architecture, 20))).toEqual([4, 1, 0])
      expect(nodesOf(at(architecture, 20))).toEqual([4, 1, 1])
    })

    it('간격이 된 걸음에 만든 파드는 그 걸음에 부르고, 걸음 크기의 배수가 아니면 올림한다', () => {
      expect(nodesOf(at(clustered(100_000, 4, { callInterval: 15 }), 15))).toEqual([4, 1, 1])
      // 15.02초 → 301걸음
      const uneven = clustered(100_000, 4, { callInterval: 15.02 })
      expect(nodesOf(at(uneven, 15))).toEqual([4, 1, 0])
      expect(nodesOf(run(uneven, 15 * ONE_SECOND + 1))).toEqual([4, 1, 1])
    })

    it('노드를 부르기를 기다리는 동안에도 늘어날 것이 남아 있다("늘리는 중")', () => {
      // 파드 최대(8)에 이미 닿아 남은 것은 노드뿐이다
      const waiting = (max: number) => elementOf(readResult(at(clustered(100_000, 4, { callInterval: 40, max }, { max: 8 }), 16)), 'c')
      expect(waiting(10)).toMatchObject({ unplaced: 4, canGrow: true })
      expect(waiting(1)).toMatchObject({ unplaced: 4, canGrow: false })
    })
  })

  describe('빈 노드를 지우기까지', () => {
    // 파드 12(노드 3)로 시작해 초당 100 이면 15초 확인에 둘로 준다: 노드 2·3 이 빈다
    const quiet = (nodes: Partial<NodeSettings>) => clustered(100, 12, nodes)

    it('AC-11 파드가 하나도 없는 채로 그 시간이 지난 뒤에 사라진다', () => {
      const architecture = quiet({ emptyWait: 20 })
      expect(nodesOf(at(architecture, 15))).toEqual([0, 3, 0])
      expect(nodesOf(justBefore(architecture, 35))).toEqual([0, 3, 0])
      expect(nodesOf(at(architecture, 35))).toEqual([0, 1, 0])
    })

    it('AC-11 0 이면 빈 다음 걸음에 사라진다', () => {
      const architecture = quiet({ emptyWait: 0 })
      const emptied = at(architecture, 15)
      expect(clusterOf(readResult(emptied)).nodes.map(({ pods }) => pods.length)).toEqual([2, 0, 0])
      expect(nodesOf(step(architecture, emptied))).toEqual([0, 1, 0])
    })

    it('AC-11 노드 최소 아래로 줄지 않는다', () => {
      expect(nodesOf(at(quiet({ emptyWait: 0, min: 2 }), 60))).toEqual([0, 2, 0])
      expect(nodesOf(at(quiet({ emptyWait: 20, min: 3 }), 60))).toEqual([0, 3, 0])
    })

    it('AC-11 0 이어도 기다리던 파드가 놓이는 노드는 뜨자마자 사라지지 않는다', () => {
      const architecture = clustered(600, 4, { emptyWait: 0 })
      expect(nodesOf(at(architecture, 75))).toEqual([1, 2, 1])
      expect(nodesOf(run(architecture, 75 * ONE_SECOND + 1))).toEqual([1, 2, 1])
    })
  })

  it('AC-12 같은 구성·같은 트래픽에서 Cluster Autoscaler 가 Karpenter 보다 늦게 따라잡는다', () => {
    // 파드 셋(노드 하나에 빈자리 하나)이 초당 600 을 받는다. 노드 방식의 값만 다르다
    const caughtUpAt = (method: NodeSettings['method']): number => {
      const architecture = clustered(600, 3, { method, ...NODE_METHOD_DEFAULTS[method].values })
      let state = createState(architecture)
      for (let steps = 1; steps <= 300 * ONE_SECOND; steps += 1) {
        state = step(architecture, state)
        const { incoming, capacity } = elementOf(readResult(state), 'c')
        if (capacity !== null && capacity >= incoming) return steps / ONE_SECOND
      }
      throw new Error('300초 안에 따라잡지 못했다')
    }
    // 15초에 만든 파드가 노드를 부르고(0초 · 5초 뒤), 노드(60 · 180초)와 파드(30초)가 뜬다
    expect(caughtUpAt('karpenter')).toBe(105)
    expect(caughtUpAt('clusterAutoscaler')).toBe(230)
  })
})
