// @vitest-environment node
// 클러스터의 다섯 차례와 처음 상태를 하나씩. 걸음으로 이어 돌린 것은 autoscale.test.ts
import { describe, expect, it } from 'vitest'
import type { NodeSettings, PodRequests } from './architecture'
import { DEFAULT_CLUSTER, DEFAULT_REQUESTS } from './products'
import {
  createPods,
  fitNodes,
  growNodes,
  initialCluster,
  keepDeployments,
  placePods,
  podCountOf,
  readCluster,
  readPods,
  removePods,
  shrinkNodes,
  type ClusterResult,
  type ClusterState,
} from './cluster'

const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 60, emptyWait: 30 }
const requestsOf = () => DEFAULT_REQUESTS // 노드(m7g.large) 하나에 넷
const POD_STARTUP = 30
const STEP = 0.05
const MINUTE = 60 / STEP
const HALF_MINUTE = 30 / STEP

const at = (steps: number) => ({ steps, stepSeconds: STEP })

// Deployment 하나(api)만 있는 클러스터. 둘 이상은 아래 SPEC-010 묶음이 본다
const initial = (count: number, nodes: NodeSettings, steps: number) => initialCluster([{ deployment: 'api', count }], nodes, requestsOf, steps)
const create = (state: ClusterState, count: number) => createPods(state, 'api', count)
const removeFrom = (state: ClusterState, deployment: string, count: number) => removePods(state, deployment, count, 0, at(0)) // 끝나는 시간 0초: 바로 사라진다
const remove = (state: ClusterState, count: number) => removeFrom(state, 'api', count)

// 클러스터의 모습과 api 의 파드 수
function read(state: ClusterState, nodes: NodeSettings, podMax: number | null, steps: number, previous: ClusterResult | null = null) {
  const cluster = readCluster(state, nodes, requestsOf, at(steps), previous)
  return { cluster, ...readPods(cluster, 'api', requestsOf, podMax, nodes.max) }
}

// 노드마다 [번호, 놓인 파드 수]
function layout(state: ClusterState): [number, number][] {
  return readCluster(state, NODES, requestsOf, at(0), null).nodes.map(({ number, pods }) => [number, pods.length])
}

function unplaced(state: ClusterState): number {
  return readPods(readCluster(state, NODES, requestsOf, at(0), null), 'api', requestsOf, null, NODES.max).unplaced
}

function place(state: ClusterState, steps: number, podStartup = POD_STARTUP): ClusterState {
  return placePods(state, NODES, requestsOf, () => ({ startupTime: podStartup, readyTime: 0 }), at(steps))
}

describe('SPEC-006 클러스터 — 처음 상태', () => {
  it('AC-2 노드 수가 올림(파드 수 ÷ 노드 하나에 놓이는 수)이고 번호가 낮은 노드부터 채운다', () => {
    const state = initial(6, NODES, 0)
    expect(layout(state)).toEqual([[1, 4], [2, 2]])
    expect(unplaced(state)).toBe(0)
    expect(read(state, NODES, null, 0, null)).toMatchObject({ count: 6, starting: 0 })
  })

  it('AC-2 노드 최소가 더 크면 노드 최소만큼 있고 남는 노드는 비어 있다', () => {
    const state = initial(3, { ...NODES, min: 3 }, 0)
    expect(layout(state)).toEqual([[1, 3], [2, 0], [3, 0]])
    expect(state.nodes.map(({ emptySince }) => emptySince)).toEqual([null, 0, 0])
  })

  it('AC-3 노드 최대까지 다 채우고 남는 파드는 자리 없음이다', () => {
    const state = initial(11, { ...NODES, max: 2 }, 0)
    expect(layout(state)).toEqual([[1, 4], [2, 4]])
    expect(read(state, { ...NODES, max: 2 }, null, 0, null)).toMatchObject({ count: 8, unplaced: 3 })
  })

  it('파드가 아주 많아도 놓인 것만 목록에 있다', () => {
    const state = initial(1e12, NODES, 0)
    expect(state.pods).toHaveLength(41) // 놓인 40 과 자리 없는 것을 센 수 하나
    expect(podCountOf(state, 'api')).toBe(1e12)
  })
})

describe('SPEC-006 클러스터 — 없애기와 놓기', () => {
  it('AC-8 가장 나중에 만든 파드부터 없앤다: 자리 없는 것, 그다음 나중에 놓인 것', () => {
    const state = create(initial(6, { ...NODES, max: 2 }, 0), 2)
    const once = remove(state, 1)
    expect([layout(once), unplaced(once)]).toEqual([[[1, 4], [2, 2]], 1])
    const more = remove(state, 4)
    expect([layout(more), unplaced(more)]).toEqual([[[1, 4], [2, 0]], 0])
  })

  it('AC-4 번호가 가장 낮은 노드의 빈자리부터 놓고, 파드가 뜨는 시간 뒤에 도는 중이 된다', () => {
    // 노드 셋에 1·0·0. 넷을 더하면 노드 1 에 셋, 노드 2 에 하나
    const state = place(create(initial(1, { ...NODES, min: 3 }, 0), 4), 100)
    expect(layout(state)).toEqual([[1, 4], [2, 1], [3, 0]])
    const readAt = (steps: number) => read(state, NODES, null, steps)
    expect(readAt(100 + HALF_MINUTE - 1)).toMatchObject({ count: 1, starting: 4 })
    expect(readAt(100 + HALF_MINUTE)).toMatchObject({ count: 5, starting: 0 })
  })

  it('뜨는 중인 노드에는 놓지 않고, 노드가 뜬 걸음부터 놓는다', () => {
    const grown = growNodes(create(initial(4, NODES, 0), 1), NODES, requestsOf, at(10))
    expect(unplaced(place(grown, 10 + MINUTE - 1))).toBe(1)
    expect(layout(place(grown, 10 + MINUTE))).toEqual([[1, 4], [2, 1]])
  })

  it('AC-29 노드가 뜨는 시각은 띄운 노드만 있고, 처음 상태의 노드는 도는 중에 다시 맞춘 것이어도 0 이다', () => {
    const grown = growNodes(create(initial(4, NODES, 200), 1), NODES, requestsOf, at(300))
    const upAt = (steps: number) => read(grown, NODES, null, steps, null).cluster.nodes.map((node) => node.upAt)

    expect(upAt(300)).toEqual([0, 75])
    expect(upAt(300 + MINUTE)).toEqual([0, 75])
  })

  it('모습이 같아도 노드가 뜬 시각이 다르면 앞의 객체를 다시 쓰지 않는다', () => {
    const readAt = (state: ClusterState, previous: ClusterResult | null) => read(state, NODES, null, 10 + MINUTE, previous).cluster
    const grown = readAt(growNodes(create(initial(4, NODES, 0), 1), NODES, requestsOf, at(10)), null)
    const waiting = create(initial(4, { ...NODES, min: 2 }, 0), 1)
    const reset = readAt(waiting, grown)

    expect(reset.nodes.map(({ upAt }) => upAt)).toEqual([0, 0])
    expect(readAt(waiting, reset)).toBe(reset)
  })

  it('놓을 것이나 빈자리가 없으면 같은 객체를 준다', () => {
    const full = initial(4, NODES, 0)
    expect(place(full, 5)).toBe(full)
    const waiting = create(full, 1)
    expect(place(waiting, 5)).toBe(waiting)
  })
})

describe('SPEC-006 클러스터 — 노드 늘리기와 줄이기', () => {
  it('AC-6 자리 없는 파드가 뜨는 중인 노드의 자리에 다 들어가면 더 띄우지 않고, 넘으면 모자란 만큼 띄운다', () => {
    const one = growNodes(create(initial(4, NODES, 0), 1), NODES, requestsOf, at(10))
    expect(one.nodes).toHaveLength(2)
    const four = create(one, 3)
    expect(growNodes(four, NODES, requestsOf, at(20))).toBe(four)
    expect(growNodes(create(four, 1), NODES, requestsOf, at(20)).nodes).toHaveLength(3)
    // 한꺼번에 아홉이 모자라면 노드 셋
    expect(growNodes(create(four, 9), NODES, requestsOf, at(20)).nodes).toHaveLength(5)
  })

  it('AC-6 노드 수는 뜨는 중인 것까지 세어 노드 최대를 넘지 않는다', () => {
    const settings = { ...NODES, max: 3 }
    const state = growNodes(create(initial(4, settings, 0), 100), settings, requestsOf, at(10))
    expect(state.nodes).toHaveLength(3)
    expect(growNodes(create(state, 10), settings, requestsOf, at(20)).nodes).toHaveLength(3)
  })

  it('AC-9 빈 노드는 빈 노드를 지우기까지(30초) 뒤에 사라지고, 사라질 수 있는 것이 남길 수보다 많으면 번호가 높은 것부터다', () => {
    const state = initial(1, { ...NODES, min: 4 }, 0)
    expect(shrinkNodes(state, { ...NODES, min: 2 }, at(HALF_MINUTE - 1))).toBe(state)
    expect(layout(shrinkNodes(state, { ...NODES, min: 2 }, at(HALF_MINUTE)))).toEqual([[1, 1], [2, 0]])
    expect(layout(shrinkNodes(state, { ...NODES, min: 1 }, at(HALF_MINUTE)))).toEqual([[1, 1]])
    expect(shrinkNodes(state, { ...NODES, min: 4 }, at(HALF_MINUTE))).toBe(state)
  })

  it('AC-9 그 사이 파드가 놓이면 남고, 다시 비면 새로 30초를 센다', () => {
    const empty = initial(4, { ...NODES, min: 2 }, 0)
    const used = shrinkNodes(place(create(empty, 1), HALF_MINUTE), { ...NODES, min: 1 }, at(HALF_MINUTE))
    expect(layout(used)).toEqual([[1, 4], [2, 1]])
    const again = shrinkNodes(remove(used, 1), { ...NODES, min: 1 }, at(1000))
    expect(shrinkNodes(again, { ...NODES, min: 1 }, at(1000 + HALF_MINUTE - 1)).nodes).toHaveLength(2)
    expect(shrinkNodes(again, { ...NODES, min: 1 }, at(1000 + HALF_MINUTE)).nodes).toHaveLength(1)
  })

  it('SPEC-008 AC-11 빈 노드를 지우기까지가 0 이면 빈 걸음에는 남고 다음 걸음에 사라진다. 노드 최소까지는 남는다', () => {
    const settings = { ...NODES, emptyWait: 0 }
    const full = initial(12, settings, 0)
    // 100걸음째에 둘째·셋째 노드의 파드가 없어진다
    const emptied = shrinkNodes(remove(full, 8), settings, at(100))
    expect(layout(emptied)).toEqual([[1, 4], [2, 0], [3, 0]])
    expect(layout(shrinkNodes(emptied, settings, at(101)))).toEqual([[1, 4]])
    expect(layout(shrinkNodes(emptied, { ...settings, min: 2 }, at(101)))).toEqual([[1, 4], [2, 0]])
  })

  it('노드 번호는 다시 쓰지 않는다', () => {
    const shrunk = shrinkNodes(initial(4, { ...NODES, min: 2 }, 0), { ...NODES, min: 1 }, at(HALF_MINUTE))
    const grown = growNodes(create(shrunk, 1), NODES, requestsOf, at(HALF_MINUTE + 1))
    expect(grown.nodes.map(({ number }) => number)).toEqual([1, 3])
  })

  it('AC-10 노드 최대가 낮아지면 번호가 높은 노드부터 없애고 거기 있던 파드는 자리를 잃는다. 만든 차례는 그대로다', () => {
    const state = create(initial(8, NODES, 0), 1)
    const fitted = fitNodes(state, { ...NODES, max: 1 }, at(10))
    expect([layout(fitted), unplaced(fitted)]).toEqual([[[1, 4]], 5])
    // 하나 없애도 놓인 것은 그대로다: 가장 나중에 만든 것이다
    expect([layout(remove(fitted, 1)), unplaced(remove(fitted, 1))]).toEqual([[[1, 4]], 4])
  })

  it('AC-10 노드 최소가 높아지면 모자란 노드를 띄운다(노드가 뜨는 시간이 걸린다)', () => {
    const fitted = fitNodes(initial(4, NODES, 0), { ...NODES, min: 3 }, at(10))
    expect(fitted.nodes.map(({ number, readyAt }) => [number, readyAt])).toEqual([[1, 0], [2, 10 + MINUTE], [3, 10 + MINUTE]])
  })
})

describe('SPEC-006 클러스터 — 화면이 읽을 모습', () => {
  const podMax = 30

  it('AC-12 자리 없는 파드 수와, 노드마다 번호·뜬 것인가·놓인 파드의 상태가 있다', () => {
    const settings = { ...NODES, max: 2 }
    const placed = place(create(initial(3, settings, 0), 2), 10)
    const { count, starting, unplaced, canGrow, cluster } = read(growNodes(placed, settings, requestsOf, at(10)), settings, podMax, 10)
    expect({ count, starting, unplaced, canGrow }).toEqual({ count: 3, starting: 1, unplaced: 1, canGrow: true })
    const running = { deployment: 'api', version: 1, phase: 'running' }
    expect(cluster).toEqual({
      instanceType: 'm7g.large',
      nodes: [
        { number: 1, up: true, upAt: 0, used: { cpu: 1800, memory: 4096 }, pods: [running, running, running, { deployment: 'api', version: 1, phase: 'starting' }] },
        { number: 2, up: false, upAt: 60.5, used: { cpu: 0, memory: 0 }, pods: [] },
      ],
      pending: [{ deployment: 'api', version: 1, count: 1 }],
    })
  })

  it('AC-12 노드의 파드는 놓인 차례다: 자리를 잃었다가 다시 놓인 앞 파드가 뒤에 온다', () => {
    // 노드 1·2 가 찬 뒤 노드 3 에 새 파드가 놓이고, 노드 2 의 자리를 잃은 파드가 노드 3 에 나중에 놓인 모습
    const state: ClusterState = {
      pods: [{ deployment: 'api', version: 1, serial: 1, node: 3, placedAt: 50, startedAt: 650, readyAt: 650 }, { deployment: 'api', version: 1, serial: 2, node: 3, placedAt: 10, startedAt: 20, readyAt: 20 }],
      nodes: [{ number: 3, readyAt: 0, emptySince: null }],
      nextNumber: 4,
      nextSerial: 3,
    }
    expect(read(state, NODES, podMax, 100, null).cluster.nodes[0].pods.map(({ phase }) => phase)).toEqual(['running', 'starting'])
  })

  it('모습이 같으면 앞의 객체를 그대로 주고, 하나라도 달라지면 새 객체를 준다', () => {
    const state = place(create(initial(3, NODES, 0), 1), 10)
    const first = read(state, NODES, podMax, 10).cluster
    expect(read(state, NODES, podMax, 11, first).cluster).toBe(first)
    expect(read(state, NODES, podMax, 10 + HALF_MINUTE, first).cluster).not.toBe(first)
  })

  it('파드는 그대로이고 빈 노드가 뜨기만 해도 새 객체다', () => {
    const state = fitNodes(initial(4, NODES, 0), { ...NODES, min: 2 }, at(0))
    const first = read(state, NODES, podMax, 0).cluster
    expect(read(state, NODES, podMax, MINUTE, first).cluster.nodes[1].up).toBe(true)
  })

  describe('늘어날 것이 남아 있는가', () => {
    const canGrow = (state: ClusterState, settings: NodeSettings, max: number | null, steps = 0) =>
      read(state, settings, max, steps).canGrow

    it('파드 최대이면 뜨는 중인 파드가 있는 동안만 남아 있다', () => {
      const state = place(create(initial(3, NODES, 0), 1), 0)
      expect(canGrow(state, NODES, 4)).toBe(true)
      expect(canGrow(state, NODES, 4, HALF_MINUTE)).toBe(false)
    })

    it('자리 없는 파드가 있으면 노드가 뜨는 중이거나 더 부를 수 있을 때 남아 있다', () => {
      const settings = { ...NODES, max: 2 }
      const waiting = create(initial(4, settings, 0), 1)
      const grown = growNodes(waiting, settings, requestsOf, at(0))
      expect(canGrow(grown, settings, 5)).toBe(true)
      // SPEC-008: 부르기까지를 기다리는 동안이다. 노드 최대면 부를 것이 없다
      expect(canGrow(waiting, settings, 5)).toBe(true)
      expect(canGrow(waiting, { ...settings, max: 1 }, 5)).toBe(false)
    })

    it('파드를 더 만들 수 있으면 빈자리가 있거나 노드를 더 띄울 수 있을 때 남아 있다', () => {
      const one = { ...NODES, max: 1 }
      expect(canGrow(initial(3, one, 0), one, 30)).toBe(true)
      expect(canGrow(initial(4, one, 0), one, 30)).toBe(false)
      expect(canGrow(initial(4, NODES, 0), NODES, 30)).toBe(true)
      expect(canGrow(initial(4, NODES, 0), NODES, 4)).toBe(false)
    })

    it('자동 확장이 꺼져 있으면 없다', () => {
      expect(canGrow(initial(3, NODES, 0), NODES, null)).toBe(false)
      expect(canGrow(place(create(initial(3, NODES, 0), 1), 0), NODES, null)).toBe(false)
    })
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 파드와 노드의 상태', () => {
  // 노드마다 놓인 파드의 Deployment 를 한 글자씩, 자리 없는 것은 만든 차례대로 "a3" 처럼
  function shape(state: ClusterState): string {
    const { nodes, pending } = readCluster(state, NODES, requestsOf, at(0), null)
    return [...nodes.map(({ pods }) => pods.map(({ deployment }) => deployment).join('') || '-'), ...pending.map(({ deployment, count }) => `${deployment}${count}`)].join(' ')
  }

  const both = (a: number, b: number, nodes: Partial<NodeSettings> = {}) =>
    initialCluster([{ deployment: 'a', count: a }, { deployment: 'b', count: b }], { ...NODES, ...nodes }, requestsOf, 0)

  it('AC-1 처음 상태의 노드 수는 두 Deployment 의 파드를 더한 수로 정해지고, 받은 차례대로 번호가 낮은 노드부터 찬다', () => {
    expect(shape(both(3, 6))).toBe('aaab bbbb b')
    expect(shape(both(3, 6, { min: 5 }))).toBe('aaab bbbb b - -')
    // 저마다 세면 둘이지만 더하면 하나에 들어간다
    expect(shape(both(2, 2))).toBe('aabb')
  })

  it('AC-2 노드 최대까지 채우고 남으면 뒤 Deployment 의 파드부터 자리가 없다', () => {
    expect(shape(both(3, 6, { max: 1 }))).toBe('aaab b5')
    expect(shape(both(6, 3, { max: 1 }))).toBe('aaaa a2 b3')
  })

  it('AC-3 자리 없는 파드는 어느 Deployment 의 것이든 만든 차례대로 놓이고, 뜨는 시간은 저마다의 것이다', () => {
    const waiting = createPods(createPods(createPods(both(3, 1), 'b', 2), 'a', 2), 'b', 1)
    expect(shape(waiting)).toBe('aaab b2 a2 b1')
    const grown = growNodes(waiting, { ...NODES, startupTime: 0 }, requestsOf, at(10))
    const placed = placePods(grown, NODES, requestsOf, (deployment) => ({ startupTime: deployment === 'a' ? 1 : 2, readyTime: 0 }), at(10))
    expect(shape(placed)).toBe('aaab bbaa b')
    const phasesAt = (steps: number) => readCluster(placed, NODES, requestsOf, at(steps), null).nodes[1].pods.map(({ phase }) => phase).join(' ')
    expect(phasesAt(10 + 1 / STEP)).toBe('starting starting running running')
  })

  it('AC-4 한 Deployment 의 파드를 없애면 다른 것은 그대로이고, 생긴 빈자리에 다른 Deployment 의 자리 없는 파드가 놓인다', () => {
    const state = both(3, 6, { max: 1 })
    const removed = removeFrom(state, 'a', 2)
    expect(shape(removed)).toBe('ab b5')
    expect(shape(place(removed, 5))).toBe('abbb b3')
    expect(podCountOf(removed, 'b')).toBe(6)
  })

  it('없애는 것은 그 Deployment 에서 가장 나중에 만든 것부터다: 사이에 낀 다른 Deployment 의 것은 건너뛴다', () => {
    const state = createPods(createPods(createPods(both(2, 2), 'a', 2), 'b', 3), 'a', 1)
    expect(shape(state)).toBe('aabb a2 b3 a1')
    expect(shape(removeFrom(state, 'a', 2))).toBe('aabb a1 b3')
    // 사이의 것이 없어지면 이어진 묶음으로 보인다
    expect(shape(removeFrom(state, 'b', 3))).toBe('aabb a3')
  })

  it('AC-5 노드 늘리기는 모든 Deployment 의 자리 없는 파드를 더해 모자란 만큼 부르고, 노드 최대는 하나다', () => {
    // 저마다 세면 하나씩 둘이지만, 더한 넷은 노드 하나에 들어간다
    const waiting = createPods(createPods(both(2, 2), 'a', 2), 'b', 2)
    expect(growNodes(waiting, NODES, requestsOf, at(10)).nodes).toHaveLength(2)
    expect(growNodes(createPods(waiting, 'a', 1), NODES, requestsOf, at(10)).nodes).toHaveLength(3)
    expect(growNodes(createPods(waiting, 'a', 100), { ...NODES, max: 3 }, requestsOf, at(10)).nodes).toHaveLength(3)
  })

  it('AC-6 어느 Deployment 의 파드라도 놓인 노드는 사라지지 않고, 모두 빈 노드만 빈 노드를 지우기까지 뒤에 사라진다', () => {
    const settled = shrinkNodes(removeFrom(both(4, 5), 'b', 4), NODES, at(10)) // aaaa b -
    expect(shape(settled)).toBe('aaaa b -')
    expect(shape(shrinkNodes(settled, NODES, at(10 + HALF_MINUTE - 1)))).toBe('aaaa b -')
    expect(shape(shrinkNodes(settled, NODES, at(10 + HALF_MINUTE)))).toBe('aaaa b')
  })

  it('노드 최대가 낮아져 없어진 노드의 파드는 어느 Deployment 의 것이든 자리를 잃고, 만든 차례는 그대로다', () => {
    expect(shape(fitNodes(both(3, 6), { ...NODES, max: 1 }, at(10)))).toBe('aaab b5')
    expect(shape(fitNodes(both(6, 1), { ...NODES, max: 1 }, at(10)))).toBe('aaaa a2 b1')
  })

  it('나간 Deployment 의 파드는 놓인 것도 자리 없는 것도 모두 없어진다. 나간 것이 없으면 같은 객체다', () => {
    const state = createPods(both(3, 2), 'b', 9)
    expect(shape(keepDeployments(state, (deployment) => deployment === 'a'))).toBe('aaa -')
    expect(keepDeployments(state, () => true)).toBe(state)
  })

  it('놓인 파드의 Deployment 만 달라져도 새 객체를 준다', () => {
    const first = readCluster(both(3, 1), NODES, requestsOf, at(0), null)
    expect(readCluster(both(3, 1), NODES, requestsOf, at(5), first)).toBe(first)
    expect(readCluster(both(2, 2), NODES, requestsOf, at(5), first)).not.toBe(first)
  })

  it('SPEC-012 놓인 자리가 같아도 요청량이 달라 쓴 양이 달라지면 새 객체를 준다', () => {
    const first = readCluster(both(3, 1), NODES, requestsOf, at(0), null)
    const sized = (requests: PodRequests) => readCluster(both(3, 1), NODES, () => requests, at(5), first)
    expect(sized({ ...DEFAULT_REQUESTS, cpu: 400 }).nodes[0].used).toEqual({ cpu: 1600, memory: 4096 })
    expect(sized({ ...DEFAULT_REQUESTS, memory: 512 }).nodes[0].used).toEqual({ cpu: 1800, memory: 2048 })
  })

  it('AC-11 늘어날 것이 남아 있는가는 클러스터의 빈자리와 노드 최대로 정해진다', () => {
    const canGrow = (state: ClusterState, deployment: string, nodeMax: number) => readPods(readCluster(state, NODES, requestsOf, at(0), null), deployment, requestsOf, 30, nodeMax).canGrow
    const full = both(2, 2)
    // 다른 Deployment 가 노드를 다 채웠고 노드 최대면 늘 곳이 없다
    expect(canGrow(full, 'a', 1)).toBe(false)
    expect(canGrow(full, 'a', 2)).toBe(true)
    // 다른 Deployment 가 비운 자리도 빈자리다
    expect(canGrow(removeFrom(full, 'b', 1), 'a', 1)).toBe(true)
    // 자리 없는 파드는 노드가 뜨는 중이거나 더 부를 수 있을 때만 남은 것이다
    const waiting = createPods(full, 'a', 1)
    expect(canGrow(waiting, 'a', 1)).toBe(false)
    expect(canGrow(growNodes(waiting, { ...NODES, max: 2 }, requestsOf, at(1)), 'a', 2)).toBe(true)
  })
})
