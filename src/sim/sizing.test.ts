// @vitest-environment node
// SPEC-012 노드의 크기: 크기가 다른 Deployment 가 섞인 클러스터를 걸음으로 이어 돌린 것. 자리를 재는 함수는 room.test.ts, 앞 판과 같은지는 v5-runs.test.ts
import { describe, expect, it } from 'vitest'
import { blocksOf } from '../display/blocks'
import type { Architecture, AutoscaleSettings, InstanceType, NodeSettings, PodRequests, SimElement } from './architecture'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from './products'
import { createState, readResult, step, type SimState } from './step'
import { OLD_LIFECYCLE, clusterOf, compute, connect, elementOf, HUNDRED, ONE_SECOND, run, source } from './testing'

// 노드는 부르기까지 1초·뜨는 시간 10초·빈 뒤 5초
const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, callInterval: 1, startupTime: 10, emptyWait: 5 }
const PODS: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: false, min: 1, max: 30, interval: 5, scaleDownWait: 0, startupTime: 2 }

// m7g.large 는 CPU 1,930m · 메모리 7,518Mi · 파드 29개까지
const HALF: PodRequests = { cpu: 900, memory: 256 } // 하나에 둘
const SMALL: PodRequests = { cpu: 100, memory: 256 }
const HUGE: PodRequests = { cpu: 2000, memory: 256 } // 빈 노드에도 들어가지 않는다

type Size = { readonly count: number; readonly requests: PodRequests; readonly autoscale?: Partial<AutoscaleSettings> }

function deployment(id: string, { count, requests, autoscale }: Size): SimElement {
  return compute(id, { ...HUNDRED, count, requests, autoscale: { ...PODS, ...autoscale } })
}

// 발생원(초당 rate)마다 하나씩 이어진 Deployment 들. 요소 목록의 차례는 받은 차례다
function cluster(sizes: Record<string, Size>, nodes: Partial<NodeSettings> = {}, rate = 1): Architecture {
  const ids = Object.keys(sizes)
  return {
    duration: 300,
    regions: seoulOnly({ nodes: { ...NODES, ...nodes } }),
    elements: [...ids.map((id) => source(`s-${id}`, rate)), ...ids.map((id) => deployment(id, sizes[id]))],
    connections: ids.map((id) => connect(`s-${id}`, id, { timeout: 60 })),
  }
}

// 노드마다 놓인 파드의 Deployment(뜨는 중인 노드는 ~, 빈 노드는 -), 그 뒤에 자리 없는 것: "aab b ~ a2"
function shapeOf(state: SimState): string {
  const { nodes, pending } = clusterOf(readResult(state))
  return [
    ...nodes.map(({ up, pods }) => (up ? pods.map((pod) => pod.deployment).join('') || '-' : '~')),
    ...pending.map((pods) => `${pods.deployment}${pods.count}`),
  ].join(' ')
}

const at = (architecture: Architecture, seconds: number, from?: SimState) => run(architecture, Math.round(seconds * ONE_SECOND), from)

describe('SPEC-012 노드의 크기 — 처음 상태', () => {
  it('AC-7 모든 파드를 요소 목록의 차례대로 처음 들어가는 노드에 담는다: 뒤의 작은 파드가 앞 노드의 남은 자리를 채운다', () => {
    // a 셋이 노드 둘에 들고(둘 + 하나), b 는 노드 1 에 하나(1,800 + 100), 나머지는 노드 2 에
    expect(shapeOf(createState(cluster({ a: { count: 3, requests: HALF }, b: { count: 4, requests: SMALL } })))).toBe('aab abbb')
    // 차례를 바꾸면 작은 것이 노드 1 을 먼저 차지한다
    expect(shapeOf(createState(cluster({ b: { count: 4, requests: SMALL }, a: { count: 3, requests: HALF } })))).toBe('bbbba aa')
  })

  it('AC-7 노드 수는 노드 최소·최대 안이다: 최소면 빈 노드가 남고, 최대면 들어가지 못한 파드가 Pending 이다', () => {
    const sizes = { a: { count: 3, requests: HALF }, b: { count: 2, requests: SMALL } }
    expect(shapeOf(createState(cluster(sizes, { min: 4 })))).toBe('aab ab - -')
    expect(shapeOf(createState(cluster(sizes, { max: 1 })))).toBe('aab a1 b1')
  })

  it('AC-3 파드 수 상한에 닿으면 CPU·메모리가 남아도 다음 노드에 놓인다', () => {
    const state = createState(cluster({ a: { count: 30, requests: { cpu: 10, memory: 16 } } }))
    expect(clusterOf(readResult(state)).nodes.map(({ pods, used }) => [pods.length, used])).toEqual([
      [29, { cpu: 290, memory: 464 }],
      [1, { cpu: 10, memory: 16 }],
    ])
  })

  it('AC-3 메모리가 모자라면 CPU 가 남아도 놓이지 않는다. 쓴 양은 크기가 다른 파드의 요청량을 더한 것이다', () => {
    const state = createState(cluster({ a: { count: 2, requests: { cpu: 250, memory: 3072 } }, b: { count: 1, requests: { cpu: 250, memory: 1375 } } }))
    expect(shapeOf(state)).toBe('aa b') // 7,518 − 6,144 = 1,374
    expect(clusterOf(readResult(state)).nodes.map(({ used }) => used)).toEqual([{ cpu: 500, memory: 6144 }, { cpu: 250, memory: 1375 }])
  })

  it.each<[InstanceType, string]>([
    ['m7g.large', 'aa aa aa aa'],
    ['r7g.large', 'aaaaa aaa'],
  ])('AC-11 메모리가 먼저 차는 워커 여덟이 %s 에서는 "%s" 로 놓인다', (instanceType, shape) => {
    expect(shapeOf(createState(cluster({ a: { count: 8, requests: { cpu: 250, memory: 3072 } } }, { instanceType })))).toBe(shape)
  })
})

describe('SPEC-012 노드의 크기 — 놓기와 노드 늘리기', () => {
  // 처음에는 a 하나와 b 하나. 5초의 확인에서 a 와 b 가 저마다 파드 최대까지 늘어난다
  const growing = (a: Partial<Size>, b: Partial<Size>, nodes: Partial<NodeSettings> = {}) => {
    const size = (max: number, requests: PodRequests, change: Partial<Size>): Size => ({ count: 1, requests, autoscale: { enabled: true, max }, ...change })
    return cluster({ a: size(3, HALF, a), b: size(3, SMALL, b) }, nodes, 10_000)
  }

  it('AC-4 앞의 큰 파드가 들어갈 곳이 없어도 뒤의 작은 파드는 들어가는 노드에 놓인다', () => {
    // 노드 1 에 a 하나와 b 여덟(1,700m). 230m 이 남아 a(900m)는 기다리고, 뒤에 만든 b 는 놓인다
    const architecture = growing({}, { count: 8, autoscale: { enabled: true, max: 10 } }, { max: 1 })
    expect(shapeOf(createState(architecture))).toBe('abbbbbbbb')
    expect(shapeOf(at(architecture, 5))).toBe('abbbbbbbbbb a2')
  })

  it('AC-4 만든 차례대로 본다: 앞의 큰 파드가 들어가면 먼저 놓이고 뒤의 작은 파드가 남은 자리에 놓인다', () => {
    expect(shapeOf(at(growing({ autoscale: { enabled: true, max: 2 } }, {}, { max: 1 }), 5))).toBe('aba b2')
  })

  it('AC-5 남은 Pending 을 빈 노드에 담아 본 수만큼 부르고, 뜨는 중인 노드에 들어갈 것은 다시 부르지 않는다', () => {
    // 5초에 a 넷이 더 생겨 하나는 노드 1 에(남은 930m), 셋은 기다린다 → 노드 둘. 둘째 노드의 남은 자리에 b 셋이 들어가 더 부르지 않는다
    const architecture = growing({ autoscale: { enabled: true, max: 5 } }, { autoscale: { enabled: true, max: 4 } })
    expect(shapeOf(at(architecture, 5))).toBe('aba ~ ~ a3 b3')
    expect(shapeOf(run(architecture, 15 * ONE_SECOND - 1))).toBe('aba ~ ~ a3 b3')
    expect(shapeOf(at(architecture, 15))).toBe('aba aab abb')
  })

  it('AC-5 노드 최대를 넘게 부르지 않는다. 뜨는 중인 노드도 센다', () => {
    const architecture = growing({ autoscale: { enabled: true, max: 5 } }, { autoscale: { enabled: true, max: 4 } }, { max: 2 })
    expect(shapeOf(at(architecture, 14))).toBe('aba ~ a3 b3')
    expect(shapeOf(at(architecture, 30))).toBe('aba aab a1 b2')
  })

  it('AC-6 빈 노드에도 들어가지 않는 파드는 끝까지 Pending 이고 노드를 부르지 않는다. 다른 Deployment 의 것은 놓이고 노드를 부른다', () => {
    const huge = cluster({ a: { count: 3, requests: HUGE }, b: { count: 2, requests: SMALL } })
    expect(shapeOf(createState(huge))).toBe('bb a3')
    expect(shapeOf(at(huge, 60))).toBe('bb a3')
    // a(큰 것)가 앞에서 기다려도 뒤의 b 가 부르는 노드는 b 에 드는 만큼이다
    const mixed = cluster({ a: { count: 2, requests: HUGE }, b: { count: 1, requests: HALF, autoscale: { enabled: true, max: 4 } } }, {}, 10_000)
    expect(shapeOf(at(mixed, 5))).toBe('bb ~ a2 b2')
    expect(shapeOf(at(mixed, 60))).toBe('bb bb a2')
  })

  it('AC-6 빈 노드에도 들어가지 않는 Deployment 는 자동 확장이 켜져 있고 노드를 더 부를 수 있어도 늘어날 것이 없어 배지가 "먼저 무너짐"이다', () => {
    const badgeOf = (requests: PodRequests) => {
      const architecture = cluster({ a: { count: 1, requests, autoscale: { enabled: true, max: 9 } } }, {}, 10_000)
      const result = readResult(at(architecture, 3))
      const block = blocksOf(architecture, result).get('a')
      return { canGrow: elementOf(result, 'a').canGrow, badge: block !== undefined && 'badge' in block ? block.badge : undefined }
    }
    expect(badgeOf(HUGE)).toEqual({ canGrow: false, badge: '먼저 무너짐' })
    expect(badgeOf(HALF)).toEqual({ canGrow: true, badge: '늘리는 중' })
  })

  it('남은 자리가 있어도 그 Deployment 의 파드가 들어가지 않으면 놓일 곳이 아니다: 노드 최대면 큰 것은 늘어날 것이 없고 작은 것은 남아 있다', () => {
    const enabled = { enabled: true, max: 9 }
    const state = createState(cluster({ a: { count: 2, requests: HALF, autoscale: enabled }, b: { count: 1, requests: { cpu: 60, memory: 16 }, autoscale: enabled } }, { max: 1 }))
    expect(['a', 'b'].map((id) => elementOf(readResult(state), id).canGrow)).toEqual([false, true])
  })
})

describe('SPEC-012 노드의 크기 — 도는 중에 설정을 바꾸면', () => {
  // a 는 셋 그대로, b 는 5초의 확인에서 넷이 여덟이 되어 2초 동안 뜬다
  const sizes = (requests: PodRequests) => ({ a: { count: 3, requests }, b: { count: 4, requests: SMALL, autoscale: { enabled: true } } })
  const BUSY = 1000
  const running = cluster(sizes(HALF), {}, BUSY)
  const before = at(running, 5.5)

  // 노드마다 그 Deployment 의 파드: 도는 중 o, 뜨는 중 ~
  const podsOf = (state: SimState, deployment: string) =>
    clusterOf(readResult(state)).nodes.map(({ number, pods }) => {
      const phases = pods.filter((pod) => pod.deployment === deployment).map(({ phase }) => (phase === 'running' ? 'o' : '~'))
      return `${number}:${phases.join('')}`
    })

  it('AC-9 한 Deployment 의 요청량을 바꾸면 그것만 새 크기의 처음 상태로 놓이고, 다른 Deployment 의 파드는 노드도 뜨는 중인 것도 그대로다', () => {
    expect(podsOf(before, 'a')).toEqual(['1:oo', '2:o'])
    expect(podsOf(before, 'b')).toEqual(['1:o', '2:ooo~~~~'])

    const changed = cluster(sizes({ cpu: 300, memory: 256 }), {}, BUSY)
    const after = step(changed, before)
    // a 는 번호가 낮은 노드부터: 노드 1 에 셋(900m)이 다 들어간다
    expect(podsOf(after, 'a')).toEqual(['1:ooo', '2:'])
    expect(podsOf(after, 'b')).toEqual(['1:o', '2:ooo~~~~'])
    expect(clusterOf(readResult(after)).nodes.map(({ used }) => used.cpu)).toEqual([1000, 700])

    // 뜨는 시간도 처음부터 다시 세지 않는다: 바꾸지 않은 것과 같은 걸음에 도는 중이 된다
    for (let steps = 1; steps <= 2 * ONE_SECOND; steps += 1) {
      expect(podsOf(run(changed, steps, before), 'b'), `${steps}걸음 뒤`).toEqual(podsOf(run(running, steps, before), 'b'))
    }
    expect(podsOf(at(changed, 2, before), 'b')).toEqual(['1:o', '2:ooooooo'])
  })

  it('AC-9 요청량을 빈 노드보다 크게 바꾸면 그 Deployment 만 모두 Pending 이 되고 다른 Deployment 는 그대로다', () => {
    const after = step(cluster(sizes(HUGE), {}, BUSY), before)
    expect(clusterOf(readResult(after)).pending).toEqual([{ deployment: 'a', version: 1, count: 3 }])
    expect(podsOf(after, 'b')).toEqual(['1:o', '2:ooo~~~~'])
  })

  it('AC-10 인스턴스 종류를 바꾸면 클러스터 전체가 처음 상태다: 늘어난 파드와 뜨는 중인 것이 없고 노드가 새 크기로 다시 놓인다. 시각은 이어진다', () => {
    const larger = cluster(sizes(HALF), { instanceType: 'm7g.xlarge' }, BUSY)
    const after = step(larger, before)

    expect(shapeOf(after)).toBe(shapeOf(createState(larger)))
    expect(podsOf(after, 'a')).toEqual(['1:ooo'])
    expect(podsOf(after, 'b')).toEqual(['1:oooo'])
    expect(readResult(after).time).toBeGreaterThan(readResult(before).time)
  })
})
