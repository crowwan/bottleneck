// @vitest-environment node
// SPEC-010 클러스터 하나에 워크로드 여럿: 걸음으로 이어 돌린 것. 상태를 바꾸는 함수 하나하나는 cluster.test.ts
import { describe, expect, it } from 'vitest'
import { baselineAt } from '../test/architectures'
import { V02_RUNS, type RecordedRun } from '../test/v02Runs'
import type { Architecture, AutoscaleSettings, NodeSettings, SimElement } from './architecture'
import { exampleBeforeLifecycle } from '../test/examplesBeforeLifecycle'
import { NODE_METHOD_DEFAULTS } from './methods'
import { DEFAULT_CLUSTER, isDeployment, PRODUCTS, seoulOnly } from './products'
import { createState, readResult, step, withoutRemoved, type SimResult, type SimState } from './step'
import { OLD_LIFECYCLE, clusterOf, compute, connect, elementOf, HUNDRED, nodesOf, ONE_SECOND, run, source } from './testing'

// 확인 5초마다 원하는 수까지, 파드가 뜨는 시간 2초. 노드는 부르기까지 1초·뜨는 시간 10초·빈 뒤 5초
const PODS: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 30, interval: 5, scaleDownWait: 0, startupTime: 2 }
const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, callInterval: 1, startupTime: 10, emptyWait: 5 }

// 처리 한도가 파드마다 초당 100 인 Deployment
function deployment(id: string, count: number, autoscale: Partial<AutoscaleSettings> = {}): SimElement {
  return compute(id, { ...HUNDRED, count, autoscale: { ...PODS, ...autoscale } })
}

// 발생원 둘 → Deployment 둘. 요소 목록의 차례는 a, b
function shared(a: SimElement, b: SimElement, rates: readonly [number, number] = [0, 0], nodes: Partial<NodeSettings> = {}): Architecture {
  return {
    duration: 300,
    regions: seoulOnly({ nodes: { ...NODES, ...nodes } }),
    elements: [source('sa', rates[0]), source('sb', rates[1]), a, b],
    connections: [connect('sa', 'a', { timeout: 60 }), connect('sb', 'b', { timeout: 60 })],
  }
}

const OFF = { enabled: false }

// 노드마다 놓인 파드의 Deployment(뜨는 중인 노드는 ~), 그 뒤에 자리 없는 것을 만든 차례대로: "aaab bb ~ a2"
function shapeOf(state: SimState): string {
  const { nodes, pending } = clusterOf(readResult(state))
  return [
    ...nodes.map(({ up, pods }) => (up ? pods.map((pod) => pod.deployment).join('') || '-' : '~')),
    ...pending.map((pods) => `${pods.deployment}${pods.count}`),
  ].join(' ')
}

const podsOf = (state: SimState, id: string) => {
  const { count, starting, unplaced } = elementOf(readResult(state), id)
  return [count, starting, unplaced]
}

const at = (architecture: Architecture, seconds: number, from?: SimState) => run(architecture, Math.round(seconds * ONE_SECOND), from)

describe('SPEC-010 클러스터 하나의 계산 — 처음 상태', () => {
  it('AC-1 두 Deployment 가 같은 노드 목록에 놓인다: 노드 수는 파드를 더한 수로 정해지고 요소 목록의 차례대로 번호가 낮은 노드부터 찬다', () => {
    const state = createState(shared(deployment('a', 3), deployment('b', 6)))
    expect(shapeOf(state)).toBe('aaab bbbb b')
    expect([podsOf(state, 'a'), podsOf(state, 'b')]).toEqual([[3, 0, 0], [6, 0, 0]])
    // 연결 방향의 차례가 아니라 요소 목록의 차례다
    const { elements, ...rest } = shared(deployment('a', 3), deployment('b', 6))
    expect(shapeOf(createState({ ...rest, elements: [...elements].reverse() }))).toBe('bbbb bbaa a')
  })

  it('AC-1 파드 수는 저마다의 규칙이다: 파드 확장이 켜져 있으면 파드 최소·최대 안, 꺼져 있으면 개수 그대로', () => {
    expect(shapeOf(createState(shared(deployment('a', 1, { min: 3 }), deployment('b', 9, { max: 2 }))))).toBe('aaab b')
    expect(shapeOf(createState(shared(deployment('a', 1, { ...OFF, min: 3 }), deployment('b', 4, { ...OFF, max: 2 }))))).toBe('abbb b')
  })

  it('AC-2 자리가 모자라면 뒤 Deployment 의 파드부터 자리 없음으로 시작하고, 처리 한도는 도는 파드만의 것이다', () => {
    const state = createState(shared(deployment('a', 3), deployment('b', 6), [0, 0], { max: 1 }))
    expect(shapeOf(state)).toBe('aaab b5')
    expect(elementOf(readResult(state), 'b')).toMatchObject({ count: 1, unplaced: 5, capacity: 100 })
  })
})

describe('SPEC-010 클러스터 하나의 계산 — 한 걸음', () => {
  it('AC-3 같은 걸음에 만든 파드는 요소 목록의 차례이고, 앞 걸음에 만든 것이 먼저 놓인다', () => {
    // 둘 다 넷씩 노드 둘을 채운다. 5초에 a 넷·b 넷(두 배까지)을 만들어 노드 둘을 부르고, 15초에 만든 차례대로 놓인다
    const architecture = shared(deployment('a', 4, { max: 8 }), deployment('b', 4, { max: 8 }), [10_000, 10_000])
    expect(shapeOf(at(architecture, 5))).toBe('aaaa bbbb ~ ~ a4 b4')
    expect(shapeOf(at(architecture, 15))).toBe('aaaa bbbb aaaa bbbb')
    // b 만 먼저 확인하면(3초마다) b 의 것이 앞이다
    const eager = shared(deployment('a', 4, { max: 6 }), deployment('b', 4, { max: 6, interval: 3 }), [10_000, 10_000])
    expect(shapeOf(at(eager, 5))).toBe('aaaa bbbb ~ b2 a2')
    expect(shapeOf(at(eager, 13))).toBe('aaaa bbbb bbaa')
  })

  it('AC-4 한 Deployment 가 줄어 생긴 빈자리에 다른 Deployment 의 기다리던 파드가 같은 걸음에 놓인다', () => {
    // 노드 하나를 둘씩 나눠 쓴다. a 는 5초에 늘려 하지만 자리가 없고, b 는 7초의 확인에서 하나로 준다
    const architecture = shared(deployment('a', 2, { max: 3 }), deployment('b', 2, { interval: 7 }), [10_000, 1], { max: 1 })
    const before = run(architecture, 7 * ONE_SECOND - 1)
    expect(shapeOf(before)).toBe('aabb a1')
    const after = step(architecture, before)
    expect(shapeOf(after)).toBe('aaba')
    expect([podsOf(after, 'a'), podsOf(after, 'b')]).toEqual([[2, 1, 0], [1, 0, 0]])
  })

  it('AC-4 다른 Deployment 가 자리를 차지하고 있으면 노드가 뜰 때까지 기다린다', () => {
    const architecture = shared(deployment('a', 2, { max: 3 }), deployment('b', 2, OFF), [10_000, 1])
    expect(podsOf(run(architecture, 15 * ONE_SECOND - 1), 'a')).toEqual([2, 0, 1])
    expect(podsOf(at(architecture, 15), 'a')).toEqual([2, 1, 0])
  })

  it('AC-5 노드 늘리기는 클러스터 전체의 자리 없는 파드로 세고, 노드 최대는 클러스터에 하나다', () => {
    // 저마다 둘씩 모자라 더하면 넷이다. 노드 하나면 된다
    const two = [deployment('a', 4, { max: 6 }), deployment('b', 4, { max: 6 })] as const
    expect(shapeOf(at(shared(...two, [10_000, 10_000]), 5))).toBe('aaaa bbbb ~ a2 b2')
    // 노드 최대 2 면 부르지 못한다. 저마다 하나씩 쓰는 것이 아니다
    expect(shapeOf(at(shared(...two, [10_000, 10_000], { max: 2 }), 60))).toBe('aaaa bbbb a2 b2')
  })

  it('AC-6 어느 Deployment 의 파드라도 놓인 노드는 남고, 모두 빈 노드만 빈 노드를 지우기까지(5초) 뒤에 사라진다', () => {
    // 5초에 a 가 하나로 줄어 노드 2 는 비고, 노드 3 에는 b 가 남는다
    const architecture = shared(deployment('a', 9), deployment('b', 3, OFF), [1, 1])
    expect(shapeOf(createState(architecture))).toBe('aaaa aaaa abbb')
    expect(shapeOf(at(architecture, 5))).toBe('a - bbb')
    expect(shapeOf(run(architecture, 10 * ONE_SECOND - 1))).toBe('a - bbb')
    expect(shapeOf(at(architecture, 10))).toBe('a bbb')
    expect(shapeOf(at(architecture, 60))).toBe('a bbb')
  })

  it('AC-7 파드 확장을 모두 꺼도 자리 없는 파드가 있으면 노드를 부르고, 빈 노드는 사라진다', () => {
    const off = (nodes: Partial<NodeSettings>) => shared(deployment('a', 3, OFF), deployment('b', 3, OFF), [0, 0], nodes)
    // 노드 최대를 올리면 1초 안에 부르고 10초 뒤에 떠서 놓인다
    const stuck = at(off({ max: 1 }), 2)
    expect(shapeOf(stuck)).toBe('aaab b2')
    expect(shapeOf(at(off({}), 1, stuck))).toBe('aaab ~ b2')
    expect(shapeOf(at(off({}), 11, stuck))).toBe('aaab bb')
    // 노드 최소를 내리면 빈 노드가 사라진다
    const spare = at(off({ min: 4 }), 6)
    expect(shapeOf(spare)).toBe('aaab bb - -')
    expect(shapeOf(step(off({}), spare))).toBe('aaab bb')
  })

  it('AC-11 다른 Deployment 가 노드 최대까지 자리를 다 차지했으면 늘어날 것이 없고, 노드를 더 부를 수 있거나 빈자리가 있으면 남아 있다', () => {
    const canGrow = (b: number, max: number) => elementOf(readResult(createState(shared(deployment('a', 2), deployment('b', b, OFF), [0, 0], { max }))), 'a').canGrow
    expect(canGrow(2, 1)).toBe(false)
    expect(canGrow(2, 2)).toBe(true)
    expect(canGrow(1, 1)).toBe(true)
  })

  it('Deployment 를 지우면 그 파드가 바로 사라져 빈자리가 되고, 다른 것의 파드는 그대로다. 걸음 없이도 같다', () => {
    const architecture = shared(deployment('a', 4, { max: 6 }), deployment('b', 4, OFF), [10_000, 1])
    const before = at(architecture, 6)
    expect(shapeOf(before)).toBe('aaaa bbbb ~ a2')
    const removed: Architecture = { ...architecture, elements: architecture.elements.filter(({ id }) => id !== 'b'), connections: architecture.connections.slice(0, 1) }
    expect(shapeOf(step(removed, before))).toBe('aaaa aa ~')
    expect(shapeOf(withoutRemoved(removed, before))).toBe('aaaa - ~ a2')
    const empty: Architecture = { ...architecture, elements: [], connections: [] }
    expect(readResult(withoutRemoved(empty, before)).clusters.size).toBe(0)
    expect(readResult(step(empty, before)).clusters.size).toBe(0)
  })
})

// 도는 중에 요소 하나를 바꾼 아키텍처(같은 자리에)
function replaced(architecture: Architecture, element: SimElement): Architecture {
  return { ...architecture, elements: architecture.elements.map((current) => (current.id === element.id ? element : current)) }
}

// 그 Deployment 의 파드마다 [노드 번호, 상태]
const seatsOf = (state: SimState, id: string) =>
  clusterOf(readResult(state)).nodes.flatMap(({ number, pods }) => pods.filter(({ deployment }) => deployment === id).map(({ phase }) => [number, phase]))

describe('SPEC-010 도는 중에 설정을 바꾸면', () => {
  // a 는 5초에 둘을 더 만들고(노드 2 의 빈자리에 하나, 하나는 자리 없음) 노드 3 이 15초에 뜬다. b 는 넷 그대로다
  const busy = (b: SimElement, nodes: Partial<NodeSettings> = {}) => shared(deployment('a', 3, { max: 5 }), b, [10_000, 1], nodes)
  const architecture = busy(deployment('b', 4, OFF))
  const before = at(architecture, 6)

  it('바꾸기 전의 모습: a 의 하나는 뜨는 중, 하나는 자리 없음이고 노드 3 이 뜨는 중이다', () => {
    expect(shapeOf(before)).toBe('aaab bbba ~ a1')
    expect(podsOf(before, 'a')).toEqual([3, 1, 1])
  })

  it('AC-8 한 Deployment 의 개수를 바꾸면 그 파드만 모두 도는 중으로 다시 놓이고, 다른 Deployment 의 파드·놓인 노드·뜨는 시각은 그대로다', () => {
    const fewer = busy(deployment('b', 1, OFF))
    const after = step(fewer, before)
    // b 하나가 번호가 낮은 노드의 빈자리에 놓이고, 남은 빈자리에 기다리던 a 가 놓인다
    expect(shapeOf(after)).toBe('aaab aa ~')
    expect(podsOf(after, 'b')).toEqual([1, 0, 0])
    expect(seatsOf(after, 'a').slice(0, 4)).toEqual(seatsOf(before, 'a'))
    // 5초에 놓인 a 는 바꾸지 않았을 때와 같은 7초에 도는 중이 되고, 노드 3 은 15초에 뜬다
    for (const next of [architecture, fewer]) {
      const until = (seconds: number) => run(next, Math.round((seconds - 6) * ONE_SECOND), before)
      expect(podsOf(until(6.95), 'a')[0]).toBe(3)
      expect(podsOf(until(7), 'a')[0]).toBe(4)
      expect(clusterOf(readResult(until(7))).nodes[2]).toMatchObject({ number: 3, up: false, upAt: 15 })
      expect(clusterOf(readResult(until(15))).nodes[2]).toMatchObject({ number: 3, up: true })
    }
  })

  it('AC-8 자리가 모자라면 노드를 이미 뜬 것으로 더 두고, 다른 Deployment 의 기다리던 파드보다 먼저 놓인다. 뜨는 중인 노드는 그대로 뜨는 중이다', () => {
    const after = step(busy(deployment('b', 6, OFF)), before)
    // 노드 1 의 하나 + 노드 2 의 셋 + 새 노드 4 의 둘. 노드 4 에 남은 자리에 a 의 하나가 놓인다
    expect(shapeOf(after)).toBe('aaab abbb ~ abb')
    expect(podsOf(after, 'b')).toEqual([6, 0, 0])
    expect(podsOf(after, 'a')).toEqual([3, 2, 0])
    // 바로 둔 노드는 처음부터 떠 있던 것과 같다(그래프에 뜬 시각의 표시가 없다)
    expect(clusterOf(readResult(after)).nodes.map(({ number, upAt }) => [number, upAt])).toEqual([[1, 0], [2, 0], [3, 15], [4, 0]])
  })

  it('AC-8 노드 최대를 넘는 파드는 자리 없음이고, 먼저 기다리던 다른 Deployment 의 뒤에 선다. 뜨는 중인 노드도 노드 최대에 센다', () => {
    const limited = (count: number) => busy(deployment('b', count, OFF), { max: 3 })
    const after = step(limited(6), at(limited(4), 6))
    expect(shapeOf(after)).toBe('aaab abbb ~ a1 b2')
    expect(shapeOf(at(limited(6), 9, after))).toBe('aaab abbb abb')
  })

  it('AC-8 다른 Deployment 의 확인 주기와 줄이기 창은 이어지고, 바꾼 것만 새로 센다', () => {
    // 저마다 5초마다 확인하고, 원하는 수(1)까지 줄기 전에 8초를 기다린다. 처음의 넷이 창에서 빠진 뒤의 확인(10초)에서 준다
    const quiet = (count: number) => shared(deployment('a', 4, { scaleDownWait: 8 }), deployment('b', count, { scaleDownWait: 8 }), [1, 1])
    const changed = at(quiet(3), 6, at(quiet(4), 4))
    expect([podsOf(changed, 'a'), podsOf(changed, 'b')]).toEqual([[1, 0, 0], [3, 0, 0]])
    // b 는 바꾼 4초(와 한 걸음)에서 10초 뒤다
    expect(podsOf(run(quiet(3), 4 * ONE_SECOND, changed), 'b')).toEqual([3, 0, 0])
    expect(podsOf(run(quiet(3), 1, run(quiet(3), 4 * ONE_SECOND, changed)), 'b')).toEqual([1, 0, 0])
  })

  it('AC-8 파드 확장을 켜고 꺼도 그 Deployment 만 맞춘다', () => {
    const on = step(busy(deployment('b', 4, { min: 5 })), before)
    expect(podsOf(on, 'b')).toEqual([5, 0, 0])
    expect(seatsOf(on, 'a').slice(0, 4)).toEqual(seatsOf(before, 'a'))
    const off = step(replaced(architecture, deployment('a', 3, OFF)), before)
    expect(shapeOf(off)).toBe('baaa bbb ~')
    expect(podsOf(off, 'a')).toEqual([3, 0, 0])
  })

  it('AC-8 줄여서 남은 노드는 빈 노드를 지우기까지(5초) 뒤에 사라진다', () => {
    const still = (count: number) => shared(deployment('a', 4, OFF), deployment('b', count, OFF))
    const after = step(still(1), at(still(8), 2))
    expect(shapeOf(after)).toBe('aaaa b -')
    expect(shapeOf(run(still(1), 5 * ONE_SECOND - 1, after))).toBe('aaaa b -')
    expect(shapeOf(run(still(1), 5 * ONE_SECOND, after))).toBe('aaaa b')
  })

  it('AC-8 노드를 부르기까지의 간격은 클러스터의 것이라 새로 세지 않는다', () => {
    const slow = (b: number) => busy(deployment('b', b, OFF), { callInterval: 10 })
    const waiting = at(slow(4), 6)
    expect(shapeOf(waiting)).toBe('aaab bbba a1')
    // b 를 다섯으로 늘려도 a 가 기다리던 자리는 노드 3 의 남은 자리다. 노드 최대 2 면 10초의 부르기를 그대로 기다린다
    const full = (b: number, max: number) => busy(deployment('b', b, OFF), { callInterval: 10, max })
    const stuck = step(full(5, 2), waiting)
    expect(shapeOf(stuck)).toBe('aaab abbb a1 b1')
    expect(shapeOf(run(full(5, 3), 4 * ONE_SECOND - 2, stuck))).toBe('aaab abbb a1 b1')
    expect(shapeOf(run(full(5, 3), 4 * ONE_SECOND - 1, stuck))).toBe('aaab abbb ~ a1 b1')
  })

  it('AC-8 둘을 함께 바꾸면 둘의 파드를 먼저 비우고 요소 목록의 차례대로 놓는다', () => {
    const still = (a: number, b: number) => shared(deployment('a', a, OFF), deployment('b', b, OFF))
    expect(shapeOf(step(still(6, 2), at(still(2, 6), 1)))).toBe('aaaa aabb')
  })

  it('AC-9·SPEC-012 인스턴스 종류를 바꾸면 클러스터 전체가 처음 상태로 맞춰진다', () => {
    const next = busy(deployment('b', 4, OFF), { instanceType: 'c7g.large' }) // 메모리로 셋
    const after = step(next, before)
    expect(shapeOf(after)).toBe('aaa bbb b')
    expect(shapeOf(after)).toBe(shapeOf(createState(next)))
    expect(readResult(after).time).toBeCloseTo(6.05, 10)
  })

  it('AC-10 노드 최대를 줄여 없어진 노드의 파드는 어느 Deployment 의 것이든 자리 없음이 된다', () => {
    const still = (max: number) => shared(deployment('a', 6, OFF), deployment('b', 5, OFF), [0, 0], { max })
    const running = at(still(10), 1)
    expect(shapeOf(running)).toBe('aaaa aabb bbb')
    const after = step(still(1), running)
    expect(shapeOf(after)).toBe('aaaa a2 b5')
    expect([podsOf(after, 'a'), podsOf(after, 'b')]).toEqual([[4, 0, 2], [0, 0, 5]])
  })

  it('AC-13 Lambda 로 바꾸면 그 파드가 바로 사라지고, 다시 EKS 로 바꾸면 다른 것을 건드리지 않고 도는 중으로 들어온다', () => {
    const lambda = replaced(architecture, compute('b', {}, 'lambda'))
    const left = step(lambda, before)
    expect(shapeOf(left)).toBe('aaaa a ~')
    expect(elementOf(readResult(left), 'b')).toMatchObject({ count: 1000, starting: 0, unplaced: null })
    const back = step(architecture, left)
    expect(shapeOf(back)).toBe('aaaa abbb ~ b')
    expect(podsOf(back, 'b')).toEqual([4, 0, 0])
    expect(podsOf(back, 'a')).toEqual(podsOf(left, 'a'))
  })

  it('AC-13 새로 놓은 Deployment 도 같다', () => {
    const next: Architecture = { ...architecture, elements: [...architecture.elements, deployment('c', 5, OFF)] }
    const after = step(next, before)
    expect(podsOf(after, 'c')).toEqual([5, 0, 0])
    expect(shapeOf(after)).toBe('aaab bbba ~ cccc ac')
    expect(seatsOf(after, 'b')).toEqual(seatsOf(before, 'b'))
  })
})

describe('SPEC-010 EKS 컴퓨트가 하나뿐인 문서는 v0.2 와 같다', () => {
  // 걸음마다 돌려 기록과 같은 모양으로 만든다. nodesOf 는 그 요소의 것으로 셀 [뜬 노드, 뜨는 중인 노드]
  function recordOf(architecture: Architecture, seconds: number, nodesOf: (result: SimResult, id: string) => readonly [number, number]): RecordedRun {
    const changes = new Map(architecture.elements.filter(isDeployment).map(({ id }) => [id, new Array<RecordedRun['changes'][string][number]>()]))
    const totals = new Map<string, [number, number]>(architecture.elements.map(({ id }) => [id, [0, 0]]))
    let state = createState(architecture)
    for (let index = 0; index <= seconds * ONE_SECOND; index += 1) {
      if (index > 0) state = step(architecture, state)
      const result = readResult(state)
      for (const [id, total] of totals) {
        total[0] += elementOf(result, id).outgoing
        total[1] += elementOf(result, id).queue
      }
      for (const [id, rows] of changes) {
        const { count, starting, unplaced, status, canGrow } = elementOf(result, id)
        const row = [index, count ?? NaN, starting ?? NaN, unplaced ?? NaN, ...nodesOf(result, id), status, canGrow] as const
        if (rows.at(-1)?.slice(1).join() !== row.slice(1).join()) rows.push(row)
      }
    }
    return { seconds, changes: Object.fromEntries(changes), totals: Object.fromEntries(totals) }
  }

  function clusterNodes(result: SimResult): readonly [number, number] {
    const { nodes } = clusterOf(result)
    const up = nodes.filter((node) => node.up).length
    return [up, nodes.length - up]
  }

  const autoscaleApi = exampleBeforeLifecycle('autoscaleApi').architecture
  const withClusterAutoscaler: Architecture = {
    ...autoscaleApi,
    regions: seoulOnly({ nodes: { ...nodesOf(autoscaleApi), method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values } }),
  }

  it.each([
    ['기준 예시', baselineAt(500), V02_RUNS.baseline],
    ['넘치는 기준 예시(초당 3,000)', baselineAt(3000), V02_RUNS.baselineBusy],
    ['"자동 확장하는 API"', autoscaleApi, V02_RUNS.autoscaleApi],
    ['Cluster Autoscaler 로 바꾼 "자동 확장하는 API"', withClusterAutoscaler, V02_RUNS.autoscaleApiClusterAutoscaler],
  ])('AC-12 %s 의 걸음마다의 파드·자리 없음·노드·상태와 흐른 양이 v0.2 와 같다', (_, architecture, expected) => {
    expect(recordOf(architecture, expected.seconds, clusterNodes)).toEqual(expected)
  })

  it('AC-12·39 "쉬다가 깨어나는 워커"(EKS 둘)도 요소마다의 결과가 v0.2 와 같고, 노드는 저마다 갖던 수를 더한 것이다', () => {
    const { architecture } = exampleBeforeLifecycle('idleWorker')
    const API_NODES = 2
    const recorded = recordOf(architecture, V02_RUNS.idleWorker.seconds, (result, id) => {
      const [up, starting] = clusterNodes(result)
      return id === 'api' ? [API_NODES, 0] : [up - API_NODES, starting]
    })
    expect(recorded).toEqual(V02_RUNS.idleWorker)
  })
})
