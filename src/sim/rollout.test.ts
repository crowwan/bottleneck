// @vitest-environment node
// SPEC-024 롤링 배포의 셈: 걸음마다 새 파드를 만들고 옛 파드를 지우는 차례, 자리가 없을 때, 자동 확장 · 리전 장애와 겹칠 때
// 식의 근거는 docs/ideas/pod-lifecycle.md 3절
import { describe, expect, it } from 'vitest'
import type { Architecture, AutoscaleSettings, NodeSettings, Region, RolloutSettings, SimElement } from './architecture'
import { FIRST_REGION_ID } from './architecture'
import { EXAMPLES, exampleById } from './examples'
import { PRODUCTS, seoulOnly } from './products'
import { DEFAULT_ROLLOUT, rolloutLimits } from './rollout'
import { createState, readHappenings, readResult, step, STEP_SECONDS, withRollout, type SimState } from './step'
import { clusterOf, clusterWith, compute, connect, elementOf, ONE_SECOND, queue, run, source } from './testing'

type Setup = {
  readonly count?: number
  readonly rollout?: Partial<RolloutSettings>
  readonly autoscale?: Partial<AutoscaleSettings>
  readonly nodes?: Partial<NodeSettings>
  readonly requests?: number // 초당 요청
  readonly outage?: Region['outage']
}

// 파드 여덟이 노드 둘에 꽉 찬 API 서버. 배포는 10초에 시작한다
function api({ count = 8, rollout, autoscale, nodes, requests = 0, outage }: Setup = {}): Architecture {
  const element = compute('api', {
    count,
    autoscale: { ...PRODUCTS.eks.settings.autoscale, ...autoscale },
    rollout: { ...DEFAULT_ROLLOUT, enabled: true, start: 10, ...rollout },
  })
  const [seoul] = seoulOnly(clusterWith({ startupTime: 20, ...nodes }))
  return { duration: 300, regions: [outage === undefined ? seoul : { ...seoul, outage }], elements: [source('user', requests), element], connections: [connect('user', 'api')] }
}

type Move = { readonly time: number; readonly text: string }
type Moment = { readonly time: number; readonly old: number; readonly updated: number; readonly ready: number; readonly pending: number; readonly running: boolean }

// 버전마다의 파드 수(Terminating 은 뺀다)
function countsOf(state: SimState): ReadonlyMap<number, number> {
  const { nodes, pending } = clusterOf(readResult(state))
  const counts = new Map<number, number>()
  for (const { version, phase } of nodes.flatMap(({ pods }) => pods)) if (phase !== 'terminating') counts.set(version, (counts.get(version) ?? 0) + 1)
  for (const { version, count } of pending) counts.set(version, (counts.get(version) ?? 0) + count)
  return counts
}

// seconds 초까지 돌리며 걸음마다의 수와, 배포가 만들고 지운 것("새 0→2")을 적는다. press: 그 시각(초)에 "지금 배포"를 누른다
function watch(architecture: Architecture, seconds: number, press: readonly number[] = []) {
  const moves: Move[] = []
  const moments: Moment[] = []
  let state = createState(architecture)
  for (let index = 1; index <= seconds * ONE_SECOND; index += 1) {
    if (press.includes((index - 1) * STEP_SECONDS)) state = withRollout(state, 'api')
    state = step(architecture, state)
    const time = Math.round(index * STEP_SECONDS * 100) / 100
    for (const happening of [...readHappenings(state).values()].flat()) {
      if (happening.type === 'replicasChanged') moves.push({ time, text: `${happening.rollout === undefined ? '확장' : happening.rollout === 'new' ? '새' : '옛'} ${happening.from}→${happening.to}` })
    }
    const { rollout, count, unplaced } = elementOf(readResult(state), 'api')
    const counts = countsOf(state)
    const updated = rollout?.state === 'running' ? (counts.get(rollout.version) ?? 0) : 0
    const all = [...counts.values()].reduce((total, each) => total + each, 0)
    moments.push({ time, old: all - updated, updated, ready: count ?? 0, pending: unplaced ?? 0, running: rollout?.state === 'running' })
  }
  return { moves, moments, state, rollout: elementOf(readResult(state), 'api').rollout }
}

const textsOf = (moves: readonly Move[]) => moves.map(({ text }) => text)

describe('SPEC-024 롤링 배포 — 셈', () => {
  it.each([
    [1, 1, 0],
    [3, 1, 0],
    [4, 1, 1],
    [8, 2, 2],
    [10, 3, 2],
  ])('AC-5 기본값(둘 다 25)일 때 replicas %d 의 maxSurge 는 올림해 %d, maxUnavailable 은 내림해 %d 이다', (replicas, surge, unavailable) => {
    expect(rolloutLimits(replicas, DEFAULT_ROLLOUT)).toEqual({ surge, unavailable })
  })

  it('AC-5 내림해 둘 다 0 이 되면 maxUnavailable 을 1 로 친다. 나누어떨어지는 비율은 하나 더 올리지 않는다', () => {
    expect(rolloutLimits(3, { maxSurge: 0, maxUnavailable: 25 })).toEqual({ surge: 0, unavailable: 1 })
    expect(rolloutLimits(100, { maxSurge: 7, maxUnavailable: 29 })).toEqual({ surge: 7, unavailable: 29 })
  })

  // 옛 파드가 오래 끝나 자리를 쥐고 있어, 새 파드가 노드가 뜬 걸음에 한꺼번에 놓이고 한꺼번에 준비된다
  it('AC-7 replicas 8 · 기본값의 배포가 새 2 → 옛 2 → 새 2 → 멈춤 → 옛 4 → 새 4 → 멈춤 → 옛 2 로 가고, 옛 파드가 0 이며 새 파드 8 이 모두 Ready 인 걸음에 끝난다', () => {
    const { moves, moments, rollout } = watch(api({ autoscale: { terminationTime: 200 } }), 120)
    expect(textsOf(moves)).toEqual(['새 0→2', '옛 8→6', '새 2→4', '옛 6→2', '새 4→8', '옛 2→0'])
    expect(moves.slice(0, 3).map(({ time }) => time)).toEqual([10, 10.05, 10.1])
    // 노드가 뜨는 20초 + 뜨고 준비되는 30초를 두 번 기다린다
    const last = moves[5].time
    expect(moves[3].time - moves[2].time).toBeCloseTo(50, 0)
    expect(rollout).toEqual({ state: 'finished', startedAt: 10, finishedAt: last })
    expect(moments.find(({ time }) => time === last)).toMatchObject({ old: 8, updated: 0, ready: 8, running: false }) // 끝난 걸음부터 새 버전이 지금 버전이다
    expect(moments.filter(({ running }) => running)).toHaveLength(Math.round((last - 10) * ONE_SECOND))
  })

  it.each([
    [8, 25, 25],
    [8, 25, 0],
    [8, 0, 25],
    [8, 100, 0],
    [8, 0, 100],
    [3, 0, 25], // 내림해 둘 다 0
    [10, 25, 25],
    [1, 25, 25],
  ])('AC-6 replicas %d 를 maxSurge %d · maxUnavailable %d 퍼센트로 배포하는 내내 파드는 N + maxSurge 를, 받지 못하는 파드는 maxUnavailable 을 넘지 않고 끝난다', (count, maxSurge, maxUnavailable) => {
    const { surge, unavailable } = rolloutLimits(count, { maxSurge, maxUnavailable })
    const { moments, rollout } = watch(api({ count, rollout: { maxSurge, maxUnavailable } }), 290)
    expect(Math.max(...moments.map(({ old, updated }) => old + updated))).toBe(count + surge)
    expect(Math.min(...moments.map(({ ready }) => ready))).toBe(count - unavailable)
    expect(rollout?.state).toBe('finished')
  })

  it('AC-8 maxUnavailable 0% 면 새 파드가 Ready 가 되기 전에는 옛 파드를 지우지 않는다', () => {
    const { moves, moments } = watch(api({ rollout: { maxUnavailable: 0 } }), 120)
    expect(textsOf(moves).slice(0, 2)).toEqual(['새 0→2', '옛 8→6'])
    expect(moves[1].time - moves[0].time).toBeGreaterThanOrEqual(30) // 뜨는 시간 20초 + 준비까지 10초
    expect(moments.every(({ ready }) => ready >= 8)).toBe(true)
  })

  it('AC-8 maxSurge 0% 면 옛 파드를 먼저 지우고, 지운 만큼 새 파드를 만든다', () => {
    const { moves } = watch(api({ rollout: { maxSurge: 0 } }), 120)
    expect(textsOf(moves).slice(0, 3)).toEqual(['옛 8→6', '새 0→2', '옛 6→4'])
    expect(moves[1].time - moves[0].time).toBeCloseTo(STEP_SECONDS, 5)
  })

  it('AC-9 옛 버전의 Ready 가 아닌 파드를 Ready 인 파드보다 먼저 지운다: 자리 없는 옛 파드가 늦게 만든 것이 아니어도 그렇다', () => {
    // 노드 둘(파드 여덟의 자리)에 파드 열. 자리 없는 둘이 옛 버전이다
    const { moves, moments, state } = watch(api({ count: 10, nodes: { max: 2 }, rollout: { maxSurge: 0, maxUnavailable: 30 } }), 11)
    // N 10, 아래 끝 7: 지울 수 있는 셋 가운데 자리 없는 둘이 먼저이고, 남은 하나만 Ready 인 것이다
    expect(textsOf(moves)[0]).toBe('옛 10→7')
    expect(moments.find(({ time }) => time === moves[0].time)).toMatchObject({ ready: 7, pending: 0 })
    expect(clusterOf(readResult(state)).pending).toEqual([{ deployment: 'api', version: 2, count: 3 }]) // Terminating 하나가 아직 자리를 쥐고 있다
  })

  it('AC-9 먼저 준비된 옛 파드가 나중에 만들어졌어도 준비 전인 것부터 지운다', () => {
    // 뜨는 시간을 줄이며 파드를 늘려, 먼저 만든 넷은 아직 뜨는 중이고 나중에 만든 하나가 먼저 준비된다
    const slow = api({ count: 4, nodes: { min: 2 }, rollout: { start: 24 }, autoscale: { enabled: true, min: 7, startupTime: 100, readyTime: 0, interval: 1000 } })
    const settled = run({ ...slow, elements: slow.elements.map((element) => withMin(element, 4)) }, ONE_SECOND)
    const three = run(slow, ONE_SECOND, settled)
    const fast = { ...slow, elements: slow.elements.map((element) => withMin(element, 8, 1)) }
    const ready = run(fast, 21 * ONE_SECOND, three)
    expect(elementOf(readResult(ready), 'api')).toMatchObject({ count: 5, starting: 3 })
    // 24초: 새 2, 이어서 지울 수 있는 2(8 + 2 − 6 − 2)가 모두 뜨는 중이던 것이다
    const after = run(fast, ONE_SECOND + 1, ready)
    const old = clusterOf(readResult(after)).nodes.flatMap(({ pods }) => pods).filter(({ version }) => version === 1)
    expect(old.filter(({ phase }) => phase === 'terminating')).toHaveLength(2)
    expect(old.filter(({ phase }) => phase === 'running')).toHaveLength(5)
  })

  it('AC-10 노드가 최대이고 자리가 없으면 새 파드가 Pending 이고, maxUnavailable 0% 에서는 배포가 끝나지 않는다', () => {
    const { moves, moments, rollout } = watch(api({ nodes: { max: 2 }, rollout: { maxUnavailable: 0 } }), 290)
    expect(textsOf(moves)).toEqual(['새 0→2'])
    expect(moments.at(-1)).toMatchObject({ old: 8, updated: 2, ready: 8, pending: 2, running: true })
    expect(rollout).toEqual({ state: 'running', version: 2, replicas: 8, updated: 2, startedAt: 10 })
  })

  it('AC-10 같은 자리에서 maxUnavailable 이 1 이상이면 옛 파드가 끝나 난 자리로 이어 가 끝난다. 그동안 새 파드가 Pending 이다', () => {
    const { moments, rollout } = watch(api({ nodes: { max: 2 }, autoscale: { terminationTime: 20 } }), 290)
    expect(moments.find(({ time }) => time === 20)).toMatchObject({ updated: 4, pending: 4 }) // 지운 둘이 30초까지 자리를 쥐고 있다
    expect(moments.find(({ time }) => time === 31)).toMatchObject({ updated: 4, pending: 2 })
    expect(rollout?.state).toBe('finished')
  })

  it('AC-10 자리 없는 옛 파드 바로 뒤에 만든 새 파드도 저마다의 버전으로 기다린다', () => {
    const { state } = watch(api({ count: 10, nodes: { max: 2 } }), 10)
    expect(clusterOf(readResult(state)).pending).toEqual([{ deployment: 'api', version: 1, count: 2 }, { deployment: 'api', version: 2, count: 3 }])
  })

  it('파드가 0 인 Deployment 의 배포는 그 걸음에 끝나고, 다음에 깨어나는 파드가 새 버전이다', () => {
    const worker = compute('api', { count: 0, autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true, method: 'queue', min: 0, max: 8 }, rollout: { ...DEFAULT_ROLLOUT, enabled: true, start: 10 } })
    const asleep: Architecture = { duration: 300, regions: seoulOnly(), elements: [source('user', 0), compute('front'), queue('queue'), worker], connections: [connect('user', 'front'), connect('front', 'queue'), connect('queue', 'api')] }
    const slept = run(asleep, 11 * ONE_SECOND)
    expect(elementOf(readResult(slept), 'api').rollout).toEqual({ state: 'finished', startedAt: 10, finishedAt: 10 })
    const busy: Architecture = { ...asleep, elements: asleep.elements.map((element) => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: 50 } } : element)) }
    const { nodes, pending } = clusterOf(readResult(run(busy, 90 * ONE_SECOND, slept)))
    const versions = [...nodes.flatMap(({ pods }) => pods), ...pending].filter(({ deployment }) => deployment === 'api').map(({ version }) => version)
    expect(new Set(versions)).toEqual(new Set([2]))
  })
})

function withMin(element: SimElement, min: number, startupTime = 100): SimElement {
  if (element.kind !== 'compute' || element.settings.autoscale === null) return element
  return { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, min, startupTime } } }
}

describe('SPEC-024 롤링 배포 — 시작', () => {
  it('AC-2 적어 둔 시각의 걸음에 한 번만 시작한다. 꺼 두면 시작하지 않고, 0초면 첫 걸음에 시작한다', () => {
    expect(watch(api(), 290).moves.filter(({ text }) => text === '새 0→2').map(({ time }) => time)).toEqual([10])
    expect(watch(api({ rollout: { enabled: false } }), 60)).toMatchObject({ moves: [], rollout: null })
    expect(watch(api({ rollout: { start: 0 } }), 1).moves[0]).toEqual({ time: STEP_SECONDS, text: '새 0→2' })
  })

  it('AC-2 도는 중에 maxSurge · maxUnavailable 을 바꾸면 진행 중인 배포가 다음 걸음부터 새 값으로 이어 간다', () => {
    const stuck = api({ nodes: { max: 2 }, rollout: { maxUnavailable: 0 } })
    const before = run(stuck, 60 * ONE_SECOND)
    expect(elementOf(readResult(before), 'api').rollout).toMatchObject({ state: 'running', updated: 2 })
    const next = step(api({ nodes: { max: 2 }, rollout: { maxUnavailable: 25 } }), before)
    expect([...readHappenings(next).values()].flat()[0]).toEqual({ type: 'replicasChanged', deployment: 'api', version: 1, rollout: 'old', from: 8, to: 6 })
    expect(elementOf(readResult(next), 'api').rollout).toMatchObject({ startedAt: 10 })
  })

  it('AC-3 "지금 배포"를 누르면 다음 걸음에 시작한다. 진행 중에 누른 것은 받지 않는다. 끝난 뒤에는 다시 할 수 있고 버전이 하나씩 는다', () => {
    const off = api({ rollout: { enabled: false } })
    const { moves, rollout, state } = watch(off, 290, [5, 20, 200])
    expect(moves.filter(({ text }) => text === '새 0→2').map(({ time }) => time)).toEqual([5.05, 200.05])
    expect(rollout?.state).toBe('finished')
    expect([...countsOf(state)]).toEqual([[3, 8]])
    expect(readResult(withRollout(createState(off), 'api')).requestedRollouts).toEqual(new Set(['api']))
    expect(readResult(step(off, withRollout(createState(off), 'api'))).requestedRollouts).toEqual(new Set())
  })

  it('AC-13 진행 중에 온 적어 둔 시작은 앞의 배포가 끝난 걸음에 이어서 시작한다', () => {
    const { moves, moments } = watch(api({ rollout: { start: 30 } }), 250, [10])
    const second = moves.filter(({ text }) => text === '새 0→2')[1]
    const at = moments.findIndex(({ time }) => time === second.time)
    expect(moves[0].time).toBe(10.05)
    expect(moments[at - 1]).toMatchObject({ old: 0, updated: 8, running: true }) // 앞의 배포: 마지막 파드가 준비되는 것만 남았다
    expect(moments[at - 1].ready).toBeLessThan(8)
    expect(moments[at]).toMatchObject({ old: 8, updated: 2, ready: 8, running: true })
  })

  it('AC-13 리전 장애 동안 배포가 멈췄다가 이어 가고, 장애 동안 지나간 시작은 끝난 뒤 그만큼 늦게 온다', () => {
    const plain = watch(api({ autoscale: { terminationTime: 200 } }), 120)
    const paused = watch(api({ autoscale: { terminationTime: 200 }, outage: { start: 30, length: 40 } }), 160)
    const later = (time: number) => (time < 30 ? time : Math.round((time + 40) * 100) / 100)
    expect(paused.moves).toEqual(plain.moves.map(({ time, text }) => ({ time: later(time), text })))
    if (plain.rollout?.state !== 'finished') throw new Error('끝나지 않았다')
    expect(paused.rollout).toEqual({ state: 'finished', startedAt: 10, finishedAt: later(plain.rollout.finishedAt) })

    expect(watch(api({ outage: { start: 5, length: 40 } }), 60).moves[0]).toEqual({ time: 50, text: '새 0→2' })
  })

  it('AC-13 장애 중인 리전에서 누른 "지금 배포"는 장애가 끝난 걸음에 시작한다', () => {
    const struck = api({ rollout: { enabled: false }, outage: { start: 5, length: 40 } })
    expect(watch(struck, 60, [20]).moves[0]).toEqual({ time: 45, text: '새 0→2' })
    expect(readResult(run(struck, ONE_SECOND, withRollout(run(struck, 20 * ONE_SECOND), 'api'))).requestedRollouts).toEqual(new Set(['api']))
  })
})

describe('SPEC-024 롤링 배포 — 배포 중의 변화', () => {
  // 파드 하나가 초당 133 을 받는다. 확인 주기 15초
  const scaled = (requests: number, autoscale: Partial<AutoscaleSettings> = {}) => api({ requests, rollout: { start: 14 }, autoscale: { enabled: true, min: 2, max: 30, scaleDownWait: 0, ...autoscale }, nodes: { max: 20 } })

  it('AC-11 배포 중에 replicas 가 늘면 늘어난 몫은 새 버전으로 만들어진다', () => {
    const { moves, moments, rollout, state } = watch(scaled(1200), 290)
    const grown = moments.filter(({ running }) => running)
    expect(Math.max(...grown.map(({ old }) => old))).toBe(8) // 옛 파드는 늘지 않는다
    expect(textsOf(moves).some((text) => text.startsWith('확장'))).toBe(false) // 배포 중에 바뀐 replicas 는 배포의 셈이 나눈다
    expect(rollout?.state).toBe('finished')
    const counts = countsOf(state)
    expect([...counts.keys()]).toEqual([2])
    expect(counts.get(2)).toBeGreaterThan(8)
  })

  it('AC-11 배포 중에 replicas 가 줄면 줄어든 몫은 옛 버전부터 지워지고, 새 버전이 N 을 넘으면 새 버전도 N 까지 줄인다', () => {
    const { moves, rollout, state } = watch(scaled(100), 200)
    expect(textsOf(moves).slice(0, 4)).toEqual(['새 0→2', '옛 8→6', '새 2→4', '새 4→2']) // 15초의 확인이 N 을 2 로 낮췄다
    expect(textsOf(moves).at(-1)).toMatch(/^옛 \d→0$/)
    expect(rollout?.state).toBe('finished')
    expect([...countsOf(state)]).toEqual([[2, 2]])
  })

  it('AC-11 파드 최대를 낮추면 있어야 할 수(N)만 바뀌고 배포가 그 수로 이어 간다', () => {
    const before = run(scaled(0, { interval: 1000 }), 14 * ONE_SECOND)
    expect(elementOf(readResult(before), 'api').rollout).toMatchObject({ replicas: 8, updated: 2 })
    expect(elementOf(readResult(step(scaled(0, { interval: 1000, max: 6 }), before)), 'api').rollout).toMatchObject({ replicas: 6, updated: 2 })
  })

  it('클러스터가 처음 상태로 맞춰지면 배포는 끝난 것이 되고 파드는 새 버전이다: replicas 를 바꿀 때도, 인스턴스 종류를 바꿀 때도', () => {
    const before = run(api(), 12 * ONE_SECOND)
    for (const changed of [api({ count: 4 }), api({ nodes: { instanceType: 'm7g.xlarge' } })]) {
      const after = step(changed, before)
      expect(elementOf(readResult(after), 'api').rollout).toEqual({ state: 'finished', startedAt: 10, finishedAt: 12 + STEP_SECONDS })
      expect([...countsOf(after).keys()]).toEqual([2])
    }
  })

  it('요소를 지우면 배포도 사라진다: 지웠다 되돌린 것은 배포한 적이 없다', () => {
    const architecture = api()
    const before = run(architecture, 12 * ONE_SECOND)
    const removed = step({ ...architecture, elements: architecture.elements.slice(0, 1), connections: [] }, before)
    expect(elementOf(readResult(step(architecture, removed)), 'api').rollout).toBeNull()
  })
})

describe('SPEC-024 롤링 배포 — 걸지 않은 것', () => {
  it.each(EXAMPLES.map(({ id, name }) => [name, id] as const))('AC-12 예시 "%s"는 배포의 값이 무엇이든 걸지 않으면 걸음마다의 결과가 같다', (_, id) => {
    const example = exampleById(id).architecture
    const turnedOff = (values: Partial<RolloutSettings>): Architecture => ({
      ...example,
      elements: example.elements.map((element) => (element.kind === 'compute' && element.settings.rollout !== null ? { ...element, settings: { ...element.settings, rollout: { ...element.settings.rollout, ...values, enabled: false } } } : element)),
    })
    const [architecture, other] = [turnedOff({}), turnedOff({ start: 5, maxSurge: 100, maxUnavailable: 0 })]
    let [a, b] = [createState(architecture), createState(other)]
    for (let index = 0; index < 120 * ONE_SECOND; index += 1) {
      a = step(architecture, a)
      b = step(other, b)
    }
    expect(readResult(b)).toEqual(readResult(a))
    expect([...readResult(a).elements.values()].every(({ rollout }) => rollout === null)).toBe(true)
    expect(readResult(a).clusters.get(FIRST_REGION_ID)?.nodes.flatMap(({ pods }) => pods).every(({ version }) => version === 1)).toBe(true)
  })
})
