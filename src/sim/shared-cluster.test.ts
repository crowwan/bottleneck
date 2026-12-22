// @vitest-environment node
// SPEC-010 클러스터 하나에 워크로드 여럿: 걸음으로 이어 돌린 것. 상태를 바꾸는 함수 하나하나는 cluster.test.ts
import { describe, expect, it } from 'vitest'
import { baselineAt } from '../test/architectures'
import { V02_RUNS, type RecordedRun } from '../test/v02Runs'
import type { Architecture, AutoscaleSettings, NodeSettings, SimElement } from './architecture'
import { exampleById } from './examples'
import { NODE_METHOD_DEFAULTS } from './methods'
import { DEFAULT_CLUSTER, isDeployment, PRODUCTS } from './products'
import { createState, readResult, step, withoutRemoved, type SimResult, type SimState } from './step'
import { clusterOf, compute, connect, elementOf, HUNDRED, ONE_SECOND, run, source } from './testing'

// 확인 5초마다 원하는 수까지, 파드가 뜨는 시간 2초. 노드는 부르기까지 1초·뜨는 시간 10초·빈 뒤 5초
const PODS: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 1, max: 30, interval: 5, scaleDownWait: 0, startupTime: 2 }
const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, podsPerNode: 4, min: 1, max: 10, callInterval: 1, startupTime: 10, emptyWait: 5 }

// 처리 한도가 파드마다 초당 100 인 Deployment
function deployment(id: string, count: number, autoscale: Partial<AutoscaleSettings> = {}): SimElement {
  return compute(id, { ...HUNDRED, count, autoscale: { ...PODS, ...autoscale } })
}

// 발생원 둘 → Deployment 둘. 요소 목록의 차례는 a, b
function shared(a: SimElement, b: SimElement, rates: readonly [number, number] = [0, 0], nodes: Partial<NodeSettings> = {}): Architecture {
  return {
    duration: 300,
    cluster: { nodes: { ...NODES, ...nodes } },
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
    expect(readResult(withoutRemoved(empty, before)).cluster).toBeNull()
    expect(readResult(step(empty, before)).cluster).toBeNull()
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

  const autoscaleApi = exampleById('autoscaleApi').architecture
  const withClusterAutoscaler: Architecture = {
    ...autoscaleApi,
    cluster: { nodes: { ...autoscaleApi.cluster.nodes, method: 'clusterAutoscaler', ...NODE_METHOD_DEFAULTS.clusterAutoscaler.values } },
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
    const { architecture } = exampleById('idleWorker')
    const API_NODES = 2
    const recorded = recordOf(architecture, V02_RUNS.idleWorker.seconds, (result, id) => {
      const [up, starting] = clusterNodes(result)
      return id === 'api' ? [API_NODES, 0] : [up - API_NODES, starting]
    })
    expect(recorded).toEqual(V02_RUNS.idleWorker)
  })
})
