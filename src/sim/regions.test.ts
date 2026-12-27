// @vitest-environment node
// SPEC-018 리전 여럿: 지연의 표, 지연을 더하는 곳, 리전마다의 클러스터. 앞 판과 견주는 것은 v6-runs.test.ts
import { describe, expect, it } from 'vitest'
import { isInRegion, REGION_CODES, withoutEmptyRegions, type Architecture, type Connection, type NodeSettings, type Region, type RegionCode, type SimElement, type SourceSettings } from './architecture'
import { costOf } from './cost'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly } from './products'
import { latencyMsBetween, REGION_INFO, zonePrefixOf } from './regions'
import { createState, readResult, step, withoutRemoved } from './step'
import { clusterOf, clusterWith, compute, connect, db, elementOf, externalApi, HUNDRED, loadBalancer, ONE_SECOND, queue, run, source } from './testing'

const SEOUL = 'seoul'
const VIRGINIA = 'virginia'

function regionsWith(virginia: Partial<NodeSettings> = {}, seoul: Partial<NodeSettings> = {}): readonly Region[] {
  return [
    { id: SEOUL, code: 'ap-northeast-2', cluster: clusterWith({ max: 100, ...seoul }) },
    { id: VIRGINIA, code: 'us-east-1', cluster: clusterWith({ max: 100, ...virginia }) },
  ]
}

function inRegion(region: string, element: SimElement): SimElement {
  if (!isInRegion(element)) throw new Error(`${element.id} 는 틀 밖의 것이다`)
  return { ...element, region }
}

// 뒤 요소를 몇 초씩 기다려도 스스로는 차지 않는 컴퓨트
const WIDE = { count: 4, concurrency: 10_000, workTime: 0.01 }

const inSeoul = (element: SimElement) => inRegion(SEOUL, element)
const inVirginia = (element: SimElement) => inRegion(VIRGINIA, element)

function from(location: SourceSettings['location'], requestsPerSecond = 10): SimElement {
  const user = source('s', requestsPerSecond)
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  return { ...user, settings: { ...user.settings, location } }
}

function architectureOf(elements: readonly SimElement[], connections: readonly Connection[], regions = regionsWith()): Architecture {
  return { duration: 300, regions, elements, connections }
}

const settled = (architecture: Architecture, seconds = 5) => readResult(run(architecture, seconds * ONE_SECOND))

describe('SPEC-018 리전 여럿 — 리전과 지연의 표', () => {
  it('두 곳 사이의 왕복 지연이 스펙의 표와 같고, 방향이 없고, 같은 곳은 0 이다', () => {
    const [seoul, tokyo, virginia, frankfurt] = REGION_CODES
    const pairs: ReadonlyArray<readonly [RegionCode, RegionCode, number]> = [
      [seoul, tokyo, 34],
      [seoul, virginia, 177],
      [seoul, frankfurt, 228],
      [tokyo, virginia, 150],
      [tokyo, frankfurt, 230],
      [virginia, frankfurt, 91],
    ]
    for (const [a, b, ms] of pairs) expect([latencyMsBetween(a, b), latencyMsBetween(b, a)], `${a} ${b}`).toEqual([ms, ms])
    for (const code of REGION_CODES) expect([latencyMsBetween(code, code), latencyMsBetween(code, null), latencyMsBetween(null, code)]).toEqual([0, 0, 0])
  })

  it('리전마다 이름과 쓰는 가용 영역 셋이 스펙의 표와 같다', () => {
    expect(REGION_CODES.map((code) => [REGION_INFO[code].name, REGION_INFO[code].zones.join(' · ')])).toEqual([
      ['서울', '2a · 2b · 2c'],
      ['도쿄', '1a · 1c · 1d'],
      ['버지니아', '1a · 1b · 1c'],
      ['프랑크푸르트', '1a · 1b · 1c'],
    ])
    expect(`${zonePrefixOf('ap-northeast-1')}${REGION_INFO['ap-northeast-1'].zones[1]}`).toBe('ap-northeast-1c')
  })
})

describe('SPEC-018 리전 여럿 — 사용자와 리전 사이의 지연', () => {
  const responseFrom = (location: SourceSettings['location'], target: SimElement) => settled(architectureOf([from(location), target], [connect('s', target.id)])).sources.get('s')

  it('AC-2 사용자의 위치가 버지니아 곁이고 부르는 요소가 서울 리전이면 응답 시간에 177ms 가 더해진다. 같은 곳이면 더해지지 않는다', () => {
    const api = compute('api', HUNDRED) // 자기 일 0.1초
    expect(responseFrom('usEast', inSeoul(api))).toEqual({ responseTime: expect.closeTo(0.277, 12), errorRate: 0 })
    expect(responseFrom('korea', inSeoul(api))).toEqual({ responseTime: 0.1, errorRate: 0 })
    expect(responseFrom('usEast', inVirginia(api))).toEqual({ responseTime: 0.1, errorRate: 0 })
  })

  it.each([['japan', 0.134], ['centralEurope', 0.328]] as const)('AC-2 위치 %s 는 제 곁의 리전에서 재고, 처음 상태에도 지연이 들어 있다', (location, expected) => {
    const architecture = architectureOf([from(location), inSeoul(compute('api', HUNDRED))], [connect('s', 'api')])
    for (const result of [readResult(createState(architecture)), settled(architecture)]) expect(result.sources.get('s')?.responseTime).toBeCloseTo(expected, 12)
  })
})

describe('SPEC-018 리전 여럿 — 리전 사이의 호출', () => {
  // 사용자는 부르는 쪽의 곁에 있어 사용자의 지연은 0 이다
  const calling = (target: SimElement, values: Parameters<typeof connect>[2] = {}, rate = 10) =>
    architectureOf([from('usEast', rate), inVirginia(compute('api', HUNDRED)), target], [connect('s', 'api'), connect('api', target.id, values)])

  it('AC-3 다른 리전의 요소를 부르면 그 호출의 응답 시간에 표의 지연이 더해지고, 부르는 쪽의 처리 한도가 그만큼 준다', () => {
    const near = elementOf(settled(calling(inVirginia(db('db')))), 'api')
    const far = elementOf(settled(calling(inSeoul(db('db')))), 'api')
    // 자기 일 0.1 + DB 0.02, 동시 처리 10
    expect(near.serviceTime).toBeCloseTo(0.12, 12)
    expect(near.capacity).toBeCloseTo(10 / 0.12, 9)
    expect(far.serviceTime).toBeCloseTo(0.297, 12)
    expect(far.capacity).toBeCloseTo(10 / 0.297, 9)
    // 부르는 비율만큼만 더해진다
    expect(elementOf(settled(calling(inSeoul(db('db')), { share: 0.5 })), 'api').serviceTime).toBeCloseTo(0.1 + 0.5 * 0.197, 12)
  })

  it('AC-3 받는 쪽의 값은 그대로다: 지연은 부르는 쪽이 기다리는 시간이다', () => {
    const { capacity, responseTime } = elementOf(settled(calling(inSeoul(db('db')))), 'db')
    expect([capacity, responseTime]).toEqual([400, 0.02])
  })

  it('AC-4 지연을 더한 시간이 타임아웃을 넘는 호출은 모두 실패하고, 넘지 않으면 실패하지 않는다', () => {
    // 지연 177ms + DB 20ms = 197ms
    const failureAt = (timeout: number) => settled(calling(inSeoul(db('db')), { timeout })).sources.get('s')
    expect(failureAt(0.2)?.errorRate).toBe(0)
    expect(failureAt(0.19)?.errorRate).toBe(1)
    expect(failureAt(0.19)?.responseTime).toBeCloseTo(0.1 + 0.19, 12) // 타임아웃까지만 기다린다
    expect(failureAt(0.15)?.errorRate).toBe(1) // 지연만으로 넘는다
  })

  it('AC-4 모두 실패하는 호출은 재시도한 만큼 받는 쪽에 더 흐른다', () => {
    const result = settled(calling(inSeoul(db('db')), { timeout: 0.15, retries: 2 }))
    expect(result.connections.get('api-db')?.flow).toBeCloseTo(30, 9)
    expect(result.sources.get('s')?.errorRate).toBe(1)
  })

  it('AC-4 받는 쪽이 넘칠 때는 넘친 만큼만 실패한다: 기다릴 수 있는 시간이 지연만큼 짧다', () => {
    // DB 의 처리 한도는 초당 400, 오는 것은 500
    const architecture = (region: typeof inSeoul) => architectureOf([from('usEast', 500), inVirginia(compute('api', WIDE)), region(db('db'))], [connect('s', 'api'), connect('api', 'db')])
    const near = settled(architecture(inVirginia), 60)
    const far = settled(architecture(inSeoul), 60)
    expect(elementOf(near, 'db').queue).toBeCloseTo(400 * 3, 6)
    expect(elementOf(far, 'db').queue).toBeCloseTo(400 * (3 - 0.177), 6)
    expect(near.sources.get('s')?.errorRate).toBeCloseTo(0.2, 2)
    expect(far.sources.get('s')?.errorRate).toBeCloseTo(0.2, 2)
  })

  it('지연만으로 타임아웃이 다 가는 호출은 같은 요소를 가까이서 부르는 쪽의 기다릴 자리를 없애지 않는다', () => {
    const near = compute('near', WIDE)
    const far = compute('far', WIDE)
    const elements = [from('korea', 500), inSeoul(loadBalancer('alb', 5000)), inSeoul(near), inVirginia(far), inSeoul(db('db'))]
    const connections = [connect('s', 'alb'), connect('alb', 'near'), connect('alb', 'far', { share: 0 }), connect('near', 'db'), connect('far', 'db', { timeout: 0.1 })]
    expect(elementOf(settled(architectureOf(elements, connections), 60), 'db').queue).toBeCloseTo(1200, 6)
  })

  it('AC-4 큐에 넣기와 꺼내기, 외부 API 와의 사이에는 지연이 없다', () => {
    const elements = (region: typeof inSeoul) => [from('usEast'), inVirginia(compute('api', HUNDRED)), region(queue('q')), inVirginia(compute('worker', HUNDRED)), externalApi('ai', { workTime: 0.5 })]
    const connections = [connect('s', 'api'), connect('api', 'q'), connect('q', 'worker'), connect('worker', 'ai')]
    const near = settled(architectureOf(elements(inVirginia), connections))
    const far = settled(architectureOf(elements(inSeoul), connections))
    expect(elementOf(far, 'api').serviceTime).toBe(0.1)
    expect(elementOf(far, 'worker').serviceTime).toBeCloseTo(0.6, 12)
    expect(far).toEqual(near)
  })
})

describe('SPEC-018 리전 여럿 — 리전마다의 클러스터', () => {
  const PODS = { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 1, max: 20, interval: 1, scaleDownWait: 0, startupTime: 1 }
  const NODES = { startupTime: 5, max: 10 }
  const api = (id: string) => compute(id, { ...HUNDRED, count: 2, autoscale: PODS })
  // 서울은 한가하고(파드 둘로 넉넉하다) 버지니아는 붐빈다
  const quiet = source('quiet', 120)
  const busy = { ...from('usEast', 900), id: 'busy' }
  const two = architectureOf([quiet, busy, inSeoul(api('seoulApi')), inVirginia(api('usApi'))], [connect('quiet', 'seoulApi'), connect('busy', 'usApi')], regionsWith(NODES, NODES))

  it('AC-5 EKS 컴퓨트는 제 리전의 클러스터에만 놓인다', () => {
    const { clusters } = readResult(createState(two))
    expect([...clusters.keys()]).toEqual([SEOUL, VIRGINIA])
    const deploymentsIn = (region: string) => [...new Set(clusters.get(region)?.nodes.flatMap(({ pods }) => pods.map(({ deployment }) => deployment)))]
    expect(deploymentsIn(SEOUL)).toEqual(['seoulApi'])
    expect(deploymentsIn(VIRGINIA)).toEqual(['usApi'])
  })

  it('AC-5 리전마다 노드의 수가 따로 늘고 준다: 한 리전만 붐비면 다른 리전의 클러스터는 그대로다', () => {
    const start = createState(two)
    const grown = run(two, 60 * ONE_SECOND, start)
    const nodesIn = (region: string, state = grown) => clusterOf(readResult(state), region).nodes.length
    expect([nodesIn(SEOUL, start), nodesIn(VIRGINIA, start)]).toEqual([1, 1])
    expect(nodesIn(SEOUL)).toBe(1)
    expect(nodesIn(VIRGINIA)).toBeGreaterThan(2)
    expect(clusterOf(readResult(grown), SEOUL)).toBe(clusterOf(readResult(start), SEOUL)) // 모습이 그대로면 같은 객체다

    const calm: Architecture = { ...two, elements: two.elements.map((element) => (element.id === 'busy' && element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: 50 } } : element)) }
    const shrunk = run(calm, 60 * ONE_SECOND, grown)
    expect([nodesIn(SEOUL, shrunk), nodesIn(VIRGINIA, shrunk)]).toEqual([1, 1])
  })

  it('AC-5 두 리전의 클러스터는 저마다 혼자 있을 때와 같이 돈다', () => {
    const alone = architectureOf([busy, inVirginia(api('usApi'))], [connect('busy', 'usApi')], regionsWith(NODES, NODES))
    let together = createState(two)
    let single = createState(alone)
    for (let count = 0; count < 60 * ONE_SECOND; count += 1) {
      together = step(two, together)
      single = step(alone, single)
      expect(clusterOf(readResult(together), VIRGINIA)).toEqual(clusterOf(readResult(single), VIRGINIA))
    }
    expect(readResult(single).clusters.has(SEOUL)).toBe(false) // Deployment 가 없는 리전에는 클러스터가 없다
  })

  it('AC-5 노드 최대와 인스턴스 종류도 리전마다의 것이다', () => {
    const uneven = { ...two, regions: regionsWith({ ...NODES, max: 1 }, { ...NODES, instanceType: 'r7g.large' }) }
    const result = readResult(run(uneven, 60 * ONE_SECOND))
    expect(clusterOf(result, VIRGINIA)).toMatchObject({ instanceType: 'm7g.large', nodes: [{ number: 1 }] })
    expect(clusterOf(result, VIRGINIA).pending.length).toBeGreaterThan(0)
    expect(clusterOf(result, SEOUL)).toMatchObject({ instanceType: 'r7g.large', pending: [] })
  })

  it('AC-5 도는 중에 다른 리전으로 옮긴 Deployment 는 앞 클러스터에서 나가고 새 클러스터에 처음 상태로 들어온다', () => {
    const grown = run(two, 60 * ONE_SECOND)
    const moved = { ...two, elements: two.elements.map((element) => (element.id === 'usApi' ? inSeoul(element) : element)) }
    const result = readResult(step(moved, grown))
    expect([...result.clusters.keys()]).toEqual([SEOUL])
    expect(elementOf(result, 'usApi')).toMatchObject({ count: 2, starting: 0, unplaced: 0 })
  })

  it('걸음 사이에 지운 Deployment 의 클러스터만 상태에서 빠진다', () => {
    const grown = run(two, 60 * ONE_SECOND)
    const removed = { ...two, elements: two.elements.filter(({ id }) => id !== 'usApi'), connections: two.connections.filter(({ to }) => to !== 'usApi') }
    const result = readResult(withoutRemoved(removed, grown))
    expect([...result.clusters.keys()]).toEqual([SEOUL])
    expect(clusterOf(result, SEOUL)).toBe(clusterOf(readResult(grown), SEOUL))
  })

  it('비용에는 리전마다 클러스터 한 줄이 있고 저마다 제 리전의 노드를 센다', () => {
    const result = readResult(run(two, 60 * ONE_SECOND))
    const lines = costOf(two, result).lines.flatMap((line) => (line.unit === 'cluster' ? [[line.region, line.nodes]] : []))
    expect(lines).toEqual([SEOUL, VIRGINIA].map((region) => [region, clusterOf(result, region).nodes.length]))
  })
})

describe('SPEC-018 리전 여럿 — 비어 있는 리전', () => {
  it('AC-11 요소가 하나도 없는 리전은 빠지고 마지막 하나는 남는다. 뺄 것이 없으면 같은 객체다', () => {
    const both = architectureOf([inSeoul(db('a')), inVirginia(db('b'))], [])
    expect(withoutEmptyRegions(both)).toBe(both)
    expect(withoutEmptyRegions(architectureOf([source('s', 1), inVirginia(db('b'))], [])).regions.map(({ id }) => id)).toEqual([VIRGINIA])
    expect(withoutEmptyRegions({ ...both, elements: [source('s', 1)] }).regions).toEqual([both.regions[0]])
    const blank: Architecture = { duration: 300, regions: seoulOnly(DEFAULT_CLUSTER), elements: [], connections: [] }
    expect(withoutEmptyRegions(blank)).toBe(blank)
  })
})
