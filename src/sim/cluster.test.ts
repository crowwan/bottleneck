// @vitest-environment node
// 클러스터의 다섯 차례와 처음 상태를 하나씩. 걸음으로 이어 돌린 것은 autoscale.test.ts
import { describe, expect, it } from 'vitest'
import type { NodeSettings } from './architecture'
import { PRODUCTS } from './products'
import {
  createPods,
  fitNodes,
  growNodes,
  initialCluster,
  placePods,
  podCountOf,
  readCluster,
  removePods,
  shrinkNodes,
  type ClusterState,
} from './cluster'

const NODES: NodeSettings = { ...PRODUCTS.eks.settings.nodes, podsPerNode: 4, min: 1, max: 10, startupTime: 60, emptyWait: 30 }
const POD_STARTUP = 30
const STEP = 0.05
const MINUTE = 60 / STEP
const HALF_MINUTE = 30 / STEP

const at = (steps: number) => ({ steps, stepSeconds: STEP })

// 노드마다 [번호, 놓인 파드 수]
function layout({ nodes, pods }: ClusterState): [number, number][] {
  return nodes.map(({ number }) => [number, pods.filter((pod) => pod?.node === number).length])
}

function unplaced(state: ClusterState): number {
  return state.waiting + state.pods.filter((pod) => pod === null).length
}

function place(state: ClusterState, steps: number, podStartup = POD_STARTUP): ClusterState {
  return placePods(state, NODES.podsPerNode, podStartup, at(steps))
}

describe('SPEC-006 클러스터 — 처음 상태', () => {
  it('AC-2 노드 수가 올림(파드 수 ÷ 노드당 파드 수)이고 번호가 낮은 노드부터 채운다', () => {
    const state = initialCluster(6, NODES, 0)
    expect(layout(state)).toEqual([[1, 4], [2, 2]])
    expect(state.waiting).toBe(0)
    expect(readCluster(state, NODES, null, at(0), null)).toMatchObject({ count: 6, starting: 0 })
  })

  it('AC-2 노드 최소가 더 크면 노드 최소만큼 있고 남는 노드는 비어 있다', () => {
    const state = initialCluster(3, { ...NODES, min: 3 }, 0)
    expect(layout(state)).toEqual([[1, 3], [2, 0], [3, 0]])
    expect(state.nodes.map(({ emptySince }) => emptySince)).toEqual([null, 0, 0])
  })

  it('AC-3 노드 최대 × 노드당 파드 수를 넘는 파드는 자리 없음이다', () => {
    const state = initialCluster(11, { ...NODES, max: 2 }, 0)
    expect(layout(state)).toEqual([[1, 4], [2, 4]])
    expect(readCluster(state, { ...NODES, max: 2 }, null, at(0), null)).toMatchObject({ count: 8, cluster: { unplaced: 3 } })
  })

  it('파드가 아주 많아도 놓인 것만 목록에 있다', () => {
    const state = initialCluster(1e12, NODES, 0)
    expect(state.pods).toHaveLength(40)
    expect(podCountOf(state)).toBe(1e12)
  })
})

describe('SPEC-006 클러스터 — 없애기와 놓기', () => {
  it('AC-8 가장 나중에 만든 파드부터 없앤다: 자리 없는 것, 그다음 나중에 놓인 것', () => {
    const state = createPods(initialCluster(6, { ...NODES, max: 2 }, 0), 2)
    const once = removePods(state, 1)
    expect([layout(once), once.waiting]).toEqual([[[1, 4], [2, 2]], 1])
    const more = removePods(state, 4)
    expect([layout(more), more.waiting]).toEqual([[[1, 4], [2, 0]], 0])
  })

  it('AC-4 번호가 가장 낮은 노드의 빈자리부터 놓고, 파드가 뜨는 시간 뒤에 도는 중이 된다', () => {
    // 노드 셋에 1·0·0. 넷을 더하면 노드 1 에 셋, 노드 2 에 하나
    const state = place(createPods(initialCluster(1, { ...NODES, min: 3 }, 0), 4), 100)
    expect(layout(state)).toEqual([[1, 4], [2, 1], [3, 0]])
    const read = (steps: number) => readCluster(state, NODES, null, at(steps), null)
    expect(read(100 + HALF_MINUTE - 1)).toMatchObject({ count: 1, starting: 4 })
    expect(read(100 + HALF_MINUTE)).toMatchObject({ count: 5, starting: 0 })
  })

  it('뜨는 중인 노드에는 놓지 않고, 노드가 뜬 걸음부터 놓는다', () => {
    const grown = growNodes(createPods(initialCluster(4, NODES, 0), 1), NODES, at(10))
    expect(unplaced(place(grown, 10 + MINUTE - 1))).toBe(1)
    expect(layout(place(grown, 10 + MINUTE))).toEqual([[1, 4], [2, 1]])
  })

  it('AC-29 노드가 뜨는 시각은 띄운 노드만 있고, 처음 상태의 노드는 도는 중에 다시 맞춘 것이어도 0 이다', () => {
    const grown = growNodes(createPods(initialCluster(4, NODES, 200), 1), NODES, at(300))
    const upAt = (steps: number) => readCluster(grown, NODES, null, at(steps), null).cluster.nodes.map((node) => node.upAt)

    expect(upAt(300)).toEqual([0, 75])
    expect(upAt(300 + MINUTE)).toEqual([0, 75])
  })

  it('모습이 같아도 노드가 뜬 시각이 다르면 앞의 객체를 다시 쓰지 않는다', () => {
    const read = (state: ClusterState, previous: Parameters<typeof readCluster>[4]) => readCluster(state, { ...NODES, min: 2 }, null, at(10 + MINUTE), previous).cluster
    const grown = read(growNodes(createPods(initialCluster(4, NODES, 0), 1), NODES, at(10)), null)
    const waiting = { ...initialCluster(4, { ...NODES, min: 2 }, 0), waiting: 1 }
    const reset = read(waiting, grown)

    expect(reset.nodes.map(({ upAt }) => upAt)).toEqual([0, 0])
    expect(read(waiting, reset)).toBe(reset)
  })

  it('놓을 것이나 빈자리가 없으면 같은 객체를 준다', () => {
    const full = initialCluster(4, NODES, 0)
    expect(place(full, 5)).toBe(full)
    const waiting = createPods(full, 1)
    expect(place(waiting, 5)).toBe(waiting)
  })
})

describe('SPEC-006 클러스터 — 노드 늘리기와 줄이기', () => {
  it('AC-6 자리 없는 파드가 뜨는 중인 노드의 자리에 다 들어가면 더 띄우지 않고, 넘으면 모자란 만큼 띄운다', () => {
    const one = growNodes(createPods(initialCluster(4, NODES, 0), 1), NODES, at(10))
    expect(one.nodes).toHaveLength(2)
    const four = createPods(one, 3)
    expect(growNodes(four, NODES, at(20))).toBe(four)
    expect(growNodes(createPods(four, 1), NODES, at(20)).nodes).toHaveLength(3)
    // 한꺼번에 아홉이 모자라면 노드 셋
    expect(growNodes(createPods(four, 9), NODES, at(20)).nodes).toHaveLength(5)
  })

  it('AC-6 노드 수는 뜨는 중인 것까지 세어 노드 최대를 넘지 않는다', () => {
    const settings = { ...NODES, max: 3 }
    const state = growNodes(createPods(initialCluster(4, settings, 0), 100), settings, at(10))
    expect(state.nodes).toHaveLength(3)
    expect(growNodes(createPods(state, 10), settings, at(20)).nodes).toHaveLength(3)
  })

  it('AC-9 빈 노드는 빈 노드를 지우기까지(30초) 뒤에 사라지고, 사라질 수 있는 것이 남길 수보다 많으면 번호가 높은 것부터다', () => {
    const state = initialCluster(1, { ...NODES, min: 4 }, 0)
    expect(shrinkNodes(state, { ...NODES, min: 2 }, at(HALF_MINUTE - 1))).toBe(state)
    expect(layout(shrinkNodes(state, { ...NODES, min: 2 }, at(HALF_MINUTE)))).toEqual([[1, 1], [2, 0]])
    expect(layout(shrinkNodes(state, { ...NODES, min: 1 }, at(HALF_MINUTE)))).toEqual([[1, 1]])
    expect(shrinkNodes(state, { ...NODES, min: 4 }, at(HALF_MINUTE))).toBe(state)
  })

  it('AC-9 그 사이 파드가 놓이면 남고, 다시 비면 새로 30초를 센다', () => {
    const empty = initialCluster(4, { ...NODES, min: 2 }, 0)
    const used = shrinkNodes(place(createPods(empty, 1), HALF_MINUTE), { ...NODES, min: 1 }, at(HALF_MINUTE))
    expect(layout(used)).toEqual([[1, 4], [2, 1]])
    const again = shrinkNodes(removePods(used, 1), { ...NODES, min: 1 }, at(1000))
    expect(shrinkNodes(again, { ...NODES, min: 1 }, at(1000 + HALF_MINUTE - 1)).nodes).toHaveLength(2)
    expect(shrinkNodes(again, { ...NODES, min: 1 }, at(1000 + HALF_MINUTE)).nodes).toHaveLength(1)
  })

  it('SPEC-008 AC-11 빈 노드를 지우기까지가 0 이면 빈 걸음에는 남고 다음 걸음에 사라진다. 노드 최소까지는 남는다', () => {
    const settings = { ...NODES, emptyWait: 0 }
    const full = initialCluster(12, settings, 0)
    // 100걸음째에 둘째·셋째 노드의 파드가 없어진다
    const emptied = shrinkNodes(removePods(full, 8), settings, at(100))
    expect(layout(emptied)).toEqual([[1, 4], [2, 0], [3, 0]])
    expect(layout(shrinkNodes(emptied, settings, at(101)))).toEqual([[1, 4]])
    expect(layout(shrinkNodes(emptied, { ...settings, min: 2 }, at(101)))).toEqual([[1, 4], [2, 0]])
  })

  it('노드 번호는 다시 쓰지 않는다', () => {
    const shrunk = shrinkNodes(initialCluster(4, { ...NODES, min: 2 }, 0), { ...NODES, min: 1 }, at(HALF_MINUTE))
    const grown = growNodes(createPods(shrunk, 1), NODES, at(HALF_MINUTE + 1))
    expect(grown.nodes.map(({ number }) => number)).toEqual([1, 3])
  })

  it('AC-10 노드 최대가 낮아지면 번호가 높은 노드부터 없애고 거기 있던 파드는 자리를 잃는다. 만든 차례는 그대로다', () => {
    const state = createPods(initialCluster(8, NODES, 0), 1)
    const fitted = fitNodes(state, { ...NODES, max: 1 }, at(10))
    expect([layout(fitted), unplaced(fitted)]).toEqual([[[1, 4]], 5])
    // 하나 없애면 가장 나중에 만든(한 번도 놓이지 않은) 것이다
    expect(removePods(fitted, 1)).toMatchObject({ waiting: 0, pods: { length: 8 } })
  })

  it('AC-10 노드 최소가 높아지면 모자란 노드를 띄운다(노드가 뜨는 시간이 걸린다)', () => {
    const fitted = fitNodes(initialCluster(4, NODES, 0), { ...NODES, min: 3 }, at(10))
    expect(fitted.nodes.map(({ number, readyAt }) => [number, readyAt])).toEqual([[1, 0], [2, 10 + MINUTE], [3, 10 + MINUTE]])
  })
})

describe('SPEC-006 클러스터 — 화면이 읽을 모습', () => {
  const podMax = 30

  it('AC-12 자리 없는 파드 수와, 노드마다 번호·뜬 것인가·놓인 파드의 상태가 있다', () => {
    const settings = { ...NODES, max: 2 }
    const placed = place(createPods(initialCluster(3, settings, 0), 2), 10)
    const { count, starting, cluster } = readCluster(growNodes(placed, settings, at(10)), settings, podMax, at(10), null)
    expect([count, starting]).toEqual([3, 1])
    expect(cluster).toEqual({
      unplaced: 1,
      podsPerNode: 4,
      nodes: [
        { number: 1, up: true, upAt: 0, pods: ['running', 'running', 'running', 'starting'] },
        { number: 2, up: false, upAt: 60.5, pods: [] },
      ],
      canGrow: true,
    })
  })

  it('AC-12 노드의 파드는 놓인 차례다: 자리를 잃었다가 다시 놓인 앞 파드가 뒤에 온다', () => {
    // 노드 1·2 가 찬 뒤 노드 3 에 새 파드가 놓이고, 노드 2 의 자리를 잃은 파드가 노드 3 에 나중에 놓인 모습
    const state: ClusterState = {
      pods: [{ node: 3, placedAt: 50, readyAt: 650 }, { node: 3, placedAt: 10, readyAt: 20 }],
      waiting: 0,
      nodes: [{ number: 3, readyAt: 0, emptySince: null }],
      nextNumber: 4,
    }
    expect(readCluster(state, NODES, podMax, at(100), null).cluster.nodes[0].pods).toEqual(['running', 'starting'])
  })

  it('모습이 같으면 앞의 객체를 그대로 주고, 하나라도 달라지면 새 객체를 준다', () => {
    const state = place(createPods(initialCluster(3, NODES, 0), 1), 10)
    const read = (steps: number, previous: Parameters<typeof readCluster>[4]) => readCluster(state, NODES, podMax, at(steps), previous).cluster
    const first = read(10, null)
    expect(read(11, first)).toBe(first)
    expect(read(10 + HALF_MINUTE, first)).not.toBe(first)
  })

  it('파드는 그대로이고 빈 노드가 뜨기만 해도 새 객체다', () => {
    const state = fitNodes(initialCluster(4, NODES, 0), { ...NODES, min: 2 }, at(0))
    const first = readCluster(state, NODES, podMax, at(0), null).cluster
    expect(readCluster(state, NODES, podMax, at(MINUTE), first).cluster.nodes[1].up).toBe(true)
  })

  describe('늘어날 것이 남아 있는가', () => {
    const canGrow = (state: ClusterState, settings: NodeSettings, max: number | null, steps = 0) =>
      readCluster(state, settings, max, at(steps), null).cluster.canGrow

    it('파드 최대이면 뜨는 중인 파드가 있는 동안만 남아 있다', () => {
      const state = place(createPods(initialCluster(3, NODES, 0), 1), 0)
      expect(canGrow(state, NODES, 4)).toBe(true)
      expect(canGrow(state, NODES, 4, HALF_MINUTE)).toBe(false)
    })

    it('자리 없는 파드가 있으면 노드가 뜨는 중이거나 더 부를 수 있을 때 남아 있다', () => {
      const settings = { ...NODES, max: 2 }
      const waiting = createPods(initialCluster(4, settings, 0), 1)
      const grown = growNodes(waiting, settings, at(0))
      expect(canGrow(grown, settings, 5)).toBe(true)
      // SPEC-008: 부르기까지를 기다리는 동안이다. 노드 최대면 부를 것이 없다
      expect(canGrow(waiting, settings, 5)).toBe(true)
      expect(canGrow(waiting, { ...settings, max: 1 }, 5)).toBe(false)
    })

    it('파드를 더 만들 수 있으면 빈자리가 있거나 노드를 더 띄울 수 있을 때 남아 있다', () => {
      const one = { ...NODES, max: 1 }
      expect(canGrow(initialCluster(3, one, 0), one, 30)).toBe(true)
      expect(canGrow(initialCluster(4, one, 0), one, 30)).toBe(false)
      expect(canGrow(initialCluster(4, NODES, 0), NODES, 30)).toBe(true)
      expect(canGrow(initialCluster(4, NODES, 0), NODES, 4)).toBe(false)
    })

    it('자동 확장이 꺼져 있으면 없다', () => {
      expect(canGrow(initialCluster(3, NODES, 0), NODES, null)).toBe(false)
      expect(canGrow(place(createPods(initialCluster(3, NODES, 0), 1), 0), NODES, null)).toBe(false)
    })
  })
})
