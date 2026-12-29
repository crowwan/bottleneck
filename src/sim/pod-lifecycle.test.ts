// @vitest-environment node
// SPEC-022 파드의 한살이: 걸음으로 이어 돌린 것. 상태를 바꾸는 함수 하나하나는 cluster.test.ts, 앞 판과 같은지는 v9-runs.test.ts
// 도는 중에 파드 최소와 최대를 같은 수로 바꿔 파드를 그 걸음에 만들고 없앤다(SPEC-006 "도는 중에 설정을 바꾸면")
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, NodeSettings, SimElement } from './architecture'
import type { PodPhase } from './cluster'
import type { Outage } from './failover'
import { DEFAULT_CLUSTER, DEFAULT_REQUESTS, PRODUCTS, seoulOnly } from './products'
import { createState, readResult, step, STEP_SECONDS, type SimState } from './step'
import { clusterOf, compute, connect, elementOf, HUNDRED, ONE_SECOND, run, source } from './testing'

// 뜨는 데 2초, 준비까지 3초, 끝나는 데 5초
const LIFE = { startupTime: 2, readyTime: 3, terminationTime: 5 }
const PODS: AutoscaleSettings = { ...PRODUCTS.eks.settings.autoscale, ...LIFE, enabled: true, interval: 1000 } // 사용률로는 늘고 줄지 않게 확인 주기를 길게
const NODES: NodeSettings = { ...DEFAULT_CLUSTER.nodes, min: 1, max: 10, startupTime: 10, emptyWait: 0 } // 노드 하나에 파드 넷

// 파드 하나가 초당 100 을 받는 Deployment. count 는 처음 파드 수, now 는 지금 있어야 하는 파드 수
function deployment(id: string, count: number, now = count, autoscale: Partial<AutoscaleSettings> = {}): SimElement {
  return compute(id, { ...HUNDRED, count, autoscale: { ...PODS, min: now, max: now, ...autoscale } })
}

function architectureOf(deployments: readonly SimElement[], nodes: Partial<NodeSettings> = {}, outage?: Outage): Architecture {
  const [seoul] = seoulOnly({ nodes: { ...NODES, ...nodes } })
  return {
    duration: 300,
    regions: [outage === undefined ? seoul : { ...seoul, outage }],
    elements: [source('s', 50), ...deployments],
    connections: deployments.map(({ id }) => connect('s', id)),
  }
}

const seconds = (value: number) => Math.round(value * ONE_SECOND)

// 노드마다 놓인 파드의 상태
const SHORT: Readonly<Record<PodPhase, string>> = { starting: 'c', notReady: '0', running: '1', terminating: 't' }
const shapeOf = (state: SimState) => clusterOf(readResult(state)).nodes.map(({ up, pods }) => (up ? pods.map(({ phase }) => SHORT[phase]).join('') || '-' : '~')).join(' ')

function podsOf(state: SimState, id = 'a') {
  const { count, starting, notReady, unplaced, terminating, capacity } = elementOf(readResult(state), id)
  return { count, starting, notReady, unplaced, terminating, capacity: Math.round(capacity ?? NaN) }
}

describe('SPEC-022 파드의 한살이 — 걸음의 계산', () => {
  it('AC-2 놓인 파드는 뜨는 시간 뒤에 Running 0/1, 준비까지 뒤에 Running 1/1 이 되고, Ready 인 파드만 처리 한도에 든다', () => {
    const grown = architectureOf([deployment('a', 1, 2)])
    const placed = step(grown, run(architectureOf([deployment('a', 1)]), 10))
    expect(podsOf(placed)).toEqual({ count: 1, starting: 1, notReady: 0, unplaced: 0, terminating: 0, capacity: 100 })

    const lastStarting = run(grown, seconds(2) - 1, placed)
    expect(shapeOf(lastStarting)).toBe('1c')
    const started = step(grown, lastStarting)
    expect(podsOf(started)).toEqual({ count: 1, starting: 0, notReady: 1, unplaced: 0, terminating: 0, capacity: 100 })

    const lastNotReady = run(grown, seconds(3) - 1, started)
    expect(podsOf(lastNotReady)).toMatchObject({ notReady: 1, capacity: 100 })
    expect(podsOf(step(grown, lastNotReady))).toEqual({ count: 2, starting: 0, notReady: 0, unplaced: 0, terminating: 0, capacity: 200 })
  })

  it('AC-2 준비까지가 0초이면 Running 0/1 을 거치지 않는다', () => {
    const grown = architectureOf([deployment('a', 1, 2, { readyTime: 0 })])
    let state = createState(architectureOf([deployment('a', 1)]))
    const shapes = new Set<string>()
    for (let count = 0; count < seconds(4); count += 1) {
      state = step(grown, state)
      shapes.add(shapeOf(state))
    }
    expect([...shapes]).toEqual(['1c', '11'])
  })

  it('AC-3 없앤 파드는 끝나는 시간 동안 Terminating 으로 남아 요청을 받지 않고 노드의 자리를 차지하다가 사라진다', () => {
    const shrunk = architectureOf([deployment('a', 3, 2)])
    const removed = step(shrunk, run(architectureOf([deployment('a', 3)]), 10))
    expect(podsOf(removed)).toEqual({ count: 2, starting: 0, notReady: 0, unplaced: 0, terminating: 1, capacity: 200 })
    expect(clusterOf(readResult(removed)).nodes[0].used).toEqual({ cpu: DEFAULT_REQUESTS.cpu * 3, memory: DEFAULT_REQUESTS.memory * 3 })

    const last = run(shrunk, seconds(5) - 1, removed)
    expect(shapeOf(last)).toBe('11t')
    const gone = step(shrunk, last)
    expect(shapeOf(gone)).toBe('11')
    expect(clusterOf(readResult(gone)).nodes[0].used).toEqual({ cpu: DEFAULT_REQUESTS.cpu * 2, memory: DEFAULT_REQUESTS.memory * 2 })
  })

  it('AC-3 뜨는 중이거나 준비 전이던 파드도 Terminating 이 되고, 끝나는 시간이 0초이면 그 걸음에 사라진다', () => {
    const grown = architectureOf([deployment('a', 1, 2)])
    const starting = run(grown, 10, createState(architectureOf([deployment('a', 1)])))
    const notReady = run(grown, seconds(3), createState(architectureOf([deployment('a', 1)])))
    expect([shapeOf(starting), shapeOf(notReady)]).toEqual(['1c', '10'])
    const back = architectureOf([deployment('a', 1)])
    expect([shapeOf(step(back, starting)), shapeOf(step(back, notReady))]).toEqual(['1t', '1t'])
    // 준비될 때가 지나도 되살아나지 않는다
    expect(shapeOf(run(back, seconds(4), notReady))).toBe('1t')

    const atOnce = architectureOf([deployment('a', 1, 1, { terminationTime: 0 })])
    expect(shapeOf(step(atOnce, notReady))).toBe('1')
  })

  it('AC-3 Pending 이던 파드는 바로 사라진다. 나중에 만든 것부터 없애므로 놓인 파드보다 먼저다', () => {
    const full = (now: number) => architectureOf([deployment('a', 6, now)], { max: 1 })
    const waiting = createState(full(6))
    expect(podsOf(waiting)).toMatchObject({ count: 4, unplaced: 2 })
    expect(podsOf(step(full(5), waiting))).toMatchObject({ count: 4, unplaced: 1, terminating: 0 })
    expect(podsOf(step(full(3), waiting))).toMatchObject({ count: 3, unplaced: 0, terminating: 1 })
  })

  it('AC-4 Terminating 인 파드는 replicas 와 파드 최소 · 최대에 들지 않는다: 줄였다가 바로 늘리면 끝나는 파드와 새 파드가 같이 있다', () => {
    const removed = step(architectureOf([deployment('a', 3, 1)]), createState(architectureOf([deployment('a', 3)])))
    expect(shapeOf(removed)).toBe('1tt')
    const again = step(architectureOf([deployment('a', 3, 3)]), removed)
    // 자리는 하나뿐이라 하나는 기다린다. 이미 끝나는 중인 것을 또 없애지도, 되살리지도 않는다
    expect(podsOf(again)).toMatchObject({ count: 1, starting: 1, unplaced: 1, terminating: 2 })
    expect(podsOf(step(architectureOf([deployment('a', 3, 1)]), again))).toMatchObject({ count: 1, starting: 0, unplaced: 0, terminating: 3 })
  })

  it('AC-4 이미 끝나는 중인 파드는 다시 없애지 않는다: 이어서 더 줄이면 남은 것 가운데 나중 것이 끝나고, 앞의 것이 사라지는 때는 그대로다', () => {
    const removed = step(architectureOf([deployment('a', 4, 3)]), createState(architectureOf([deployment('a', 4)])))
    const fewer = architectureOf([deployment('a', 4, 2)])
    const again = run(fewer, seconds(2), removed)
    expect(shapeOf(again)).toBe('11tt')
    expect(shapeOf(run(fewer, seconds(5), removed))).toBe('11t')
  })

  it('준비 전인 파드는 뜨는 중으로 쳐서, 파드 최대와 노드 최대에 닿았어도 준비될 때까지 늘어날 것이 남아 있다', () => {
    const one = { max: 1 }
    const grown = architectureOf([deployment('a', 3, 4)], one)
    const notReady = run(grown, seconds(3), createState(architectureOf([deployment('a', 3)], one)))
    expect(shapeOf(notReady)).toBe('1110')
    expect(elementOf(readResult(notReady), 'a').canGrow).toBe(true)
    expect(elementOf(readResult(run(grown, seconds(3), notReady)), 'a').canGrow).toBe(false)
  })

  it('AC-4 파드 수 확인도 Terminating 을 세지 않는다: 줄이고 난 다음 확인에서 더 줄이거나 늘리지 않는다', () => {
    // 초당 50 을 파드 하나가 50% 로 받는다. 넷에서 하나로 줄인 뒤에는 그대로다
    const architecture = architectureOf([deployment('a', 4, 4, { min: 1, max: 10, interval: 1, scaleDownWait: 0 })])
    const checked = run(architecture, seconds(1))
    expect(podsOf(checked)).toMatchObject({ count: 1, terminating: 3 })
    expect(podsOf(run(architecture, seconds(3), checked))).toMatchObject({ count: 1, starting: 0, unplaced: 0, terminating: 3 })
  })

  it('AC-5 Terminating 인 파드가 있는 노드는 지워지지 않고, 마지막 파드가 사라진 때부터 "빈 노드를 지우기까지"를 센다', () => {
    const shrunk = architectureOf([deployment('a', 6, 4)], { emptyWait: 3 })
    const removed = step(shrunk, createState(architectureOf([deployment('a', 6)], { emptyWait: 3 })))
    expect(shapeOf(removed)).toBe('1111 tt')
    const gone = run(shrunk, seconds(5), removed)
    expect(shapeOf(gone)).toBe('1111 -')
    expect(shapeOf(run(shrunk, seconds(3) - 1, gone))).toBe('1111 -')
    expect(shapeOf(run(shrunk, seconds(3), gone))).toBe('1111')
  })

  it('AC-6 Terminating 이 쥔 자리에는 다른 Deployment 의 파드가 놓이지 못하고, 사라진 걸음에 놓인다. 기다리는 동안은 늘어날 것이 남아 있다', () => {
    const one = { max: 1 }
    const full = createState(architectureOf([deployment('a', 3), deployment('b', 1)], one))
    const swapped = architectureOf([deployment('a', 3, 2), deployment('b', 1, 2)], one)
    const waiting = run(swapped, seconds(5), full)
    expect(shapeOf(waiting)).toBe('11t1')
    expect(podsOf(waiting, 'b')).toMatchObject({ count: 1, unplaced: 1 })
    expect(elementOf(readResult(waiting), 'b').canGrow).toBe(true)
    const placed = step(swapped, waiting)
    expect(shapeOf(placed)).toBe('111c')
    expect(podsOf(placed, 'b')).toMatchObject({ count: 1, starting: 1, unplaced: 0 })
  })

  it('AC-9 도는 중에 세 값을 바꾸면 클러스터가 처음 상태로 맞춰지지 않고, 이미 뜨는 중이거나 끝나는 중인 파드의 때는 그대로이며 그 뒤의 파드부터 쓰인다', () => {
    const LONG = { startupTime: 20, readyTime: 30, terminationTime: 40 }
    const removed = step(architectureOf([deployment('a', 2, 1)]), createState(architectureOf([deployment('a', 2)])))
    const mixed = step(architectureOf([deployment('a', 2, 2)]), removed)
    expect(shapeOf(mixed)).toBe('1tc')

    // 값만 바꾸면 그 걸음에는 아무것도 바뀌지 않고, 앞의 것은 앞의 때에 뜨고 준비되고 사라진다
    const changed = architectureOf([deployment('a', 2, 2, LONG)])
    expect(shapeOf(step(changed, mixed))).toBe('1tc')
    expect(shapeOf(run(changed, seconds(2), mixed))).toBe('1t0')
    expect(shapeOf(run(changed, seconds(5), mixed))).toBe('11')

    // 그 뒤에 만들고 없앤 것은 새 값이다
    const settled = run(changed, seconds(6), mixed)
    const grown = architectureOf([deployment('a', 2, 3, LONG)])
    const placed = step(grown, settled)
    expect([20, 50].map((time) => shapeOf(run(grown, seconds(time) - 1, placed)))).toEqual(['11c', '110'])
    expect(shapeOf(run(grown, seconds(50), placed))).toBe('111')
    const ended = step(changed, placed)
    expect(shapeOf(run(changed, seconds(40) - 1, ended))).toBe('11t')
    expect(shapeOf(run(changed, seconds(40), ended))).toBe('11')
  })

  it('AC-10 리전 장애 동안 뜨는 중 · 준비 중 · 끝나는 중인 파드가 멈췄다가 끝나면 그 자리에서 이어 간다', () => {
    const outage = { start: 4, length: 20 }
    // 0초에 하나를 없애고 하나를 만들고(끝나는 데 5초, 준비되는 데 5초), 3초에 하나를 더 만든다
    function shapes(struck?: Outage): readonly string[] {
      const of = (count: number, now: number) => architectureOf([deployment('a', count, now)], {}, struck)
      let state = step(of(2, 1), createState(of(2, 2)))
      const seen: string[] = []
      for (let time = 2 * STEP_SECONDS; time < 40; time += STEP_SECONDS) {
        state = step(of(2, time < 3 ? 2 : 3), state)
        seen.push(shapeOf(state))
      }
      return seen
    }
    const [calm, struck] = [shapes(), shapes(outage)]
    const before = seconds(outage.start) - 2 // 4초의 걸음의 자리(첫 자리가 2걸음째다)
    expect(calm[before - 1]).toBe('1t0c') // 멈추는 때에 셋이 다 있다
    expect(struck.slice(0, before)).toEqual(calm.slice(0, before))
    expect(new Set(struck.slice(before, before + seconds(outage.length)))).toEqual(new Set(['1t0c']))
    const after = struck.slice(before + seconds(outage.length))
    expect(after).toEqual(calm.slice(before, before + after.length))
    expect(after.at(-1)).toBe('111')
  })

  it('요청량을 바꿔 처음 상태로 맞추면 Terminating 을 거치지 않고, 이미 끝나는 중이던 것도 함께 없어진다', () => {
    const removed = step(architectureOf([deployment('a', 3, 2)]), createState(architectureOf([deployment('a', 3)])))
    expect(shapeOf(removed)).toBe('11t')
    const base = deployment('a', 3, 2)
    if (base.kind !== 'compute') throw new Error('Deployment 가 아니다')
    const resized = architectureOf([{ ...base, settings: { ...base.settings, requests: { cpu: 100, memory: 100 } } }])
    expect(shapeOf(step(resized, removed))).toBe('11')
  })

  it('노드 최대를 낮춰 노드가 없어지면 거기서 끝나는 중이던 파드는 사라지고, 나머지만 자리를 잃는다', () => {
    const shrunk = (nodes: Partial<NodeSettings>) => architectureOf([deployment('a', 7, 6)], nodes)
    const removed = step(shrunk({}), createState(architectureOf([deployment('a', 7)])))
    expect(shapeOf(removed)).toBe('1111 11t')
    expect(podsOf(step(shrunk({ max: 1 }), removed))).toMatchObject({ count: 4, unplaced: 2, terminating: 0 })
  })

  it('자동 확장을 꺼도 개수를 고치면 지금처럼 한 번에 맞춘다', () => {
    const off = (count: number) => architectureOf([deployment('a', count, count, { enabled: false })])
    expect(shapeOf(step(off(2), createState(off(4))))).toBe('11')
  })
})
