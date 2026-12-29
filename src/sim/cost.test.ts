// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { FIRST_REGION_ID, type Architecture, type ClusterSettings, type SimElement } from './architecture'
import { costOf, type Cost, type CostSource } from './cost'
import { exampleById } from './examples'
import { DEFAULT_CLUSTER, PRODUCTS, seoulOnly, type ProductId } from './products'
import { createState, readResult, type SimState } from './step'
import { OLD_LIFECYCLE, cache, clusterOf, clusterWith, compute, connect, db, externalApi, HUNDRED, loadBalancer, ONE_SECOND, queue, run, source } from './testing'

function architectureOf(elements: readonly SimElement[], cluster = DEFAULT_CLUSTER): Architecture {
  return { duration: 300, regions: seoulOnly(cluster), elements, connections: [] }
}

// 요소마다의 초당 양과 한 건에 걸리는 시간을 적어 만든 결과. nodes 는 노드 수
function resultOf(flows: Record<string, { incoming?: number; outgoing?: number; serviceTime?: number }> = {}, nodes: number | null = null): CostSource {
  return {
    elements: new Map(Object.entries(flows).map(([id, flow]) => [id, { incoming: 0, outgoing: 0, serviceTime: 0, ...flow }])),
    clusters: new Map(nodes === null ? [] : [[FIRST_REGION_ID, { nodes: Array.from({ length: nodes }) }]]),
  }
}

// 줄마다 [요소 id, 시간당 값]. 더하고 곱하며 생기는 아주 작은 오차는 지운다
function pricesOf({ lines }: Cost): [string | null, number][] {
  return lines.map(({ id, hourly }) => [id, Number(hourly.toFixed(9))])
}

const costAt = (architecture: Architecture, state: SimState) => costOf(architecture, readResult(state))

describe('SPEC-013 비용 보기 — 시간으로 내는 것', () => {
  it.each<[ProductId, SimElement, number, string]>([
    ['elasticache', cache('x'), 0.192, 'cache.m7g.large'],
    ['rdsSmall', db('x', {}, 'rdsSmall'), 0.102, 'db.t4g.medium'],
    ['rdsMedium', db('x', {}, 'rdsMedium'), 0.2344, 'db.m7g.large'],
    ['rdsLarge', db('x', {}, 'rdsLarge'), 0.4688, 'db.m7g.xlarge'],
  ])('AC-2 %s 는 요소 하나에 인스턴스 한 대의 값이고, 지나간 양에 따라 바뀌지 않는다', (_, element, hourly, instance) => {
    const line = { id: 'x', unit: 'instance', hourly, instance, count: 1 }
    expect(costOf(architectureOf([element]), resultOf()).lines).toEqual([line])
    expect(costOf(architectureOf([element]), resultOf({ x: { incoming: 900, outgoing: 900 } })).lines).toEqual([line])
  })

  it('AC-2 ALB 는 지나간 것이 없어도 기본 값이고, 요소가 둘이면 두 배다', () => {
    const cost = costOf(architectureOf([loadBalancer('a', 5000), loadBalancer('b', 5000)]), resultOf())
    expect(pricesOf(cost)).toEqual([['a', 0.0225], ['b', 0.0225]])
    expect(cost.hourly).toBeCloseTo(0.045, 12)
  })
})

describe('SPEC-013 비용 보기 — EKS', () => {
  it('AC-3 Deployment 가 여럿이어도 클러스터 한 줄이고, 첫 Deployment 의 자리에 있다', () => {
    const elements = [db('db'), compute('api'), loadBalancer('alb', 5000), compute('worker')]
    const { lines } = costOf(architectureOf(elements), resultOf({}, 4))
    expect(lines.map(({ id, unit }) => id ?? unit)).toEqual(['db', 'cluster', 'alb'])
    // 0.10 + 4 × 0.1003
    expect(lines[1]).toEqual({ id: null, unit: 'cluster', region: FIRST_REGION_ID, hourly: expect.closeTo(0.5012, 12), clusterPrice: 0.1, instanceType: 'm7g.large', nodes: 4 })
  })

  it('AC-3 Deployment 가 없으면 클러스터 값도 없다. Lambda 만 있어도 그렇다', () => {
    expect(costOf(architectureOf([]), resultOf())).toEqual({ lines: [], hourly: 0, monthly: 0 })
    expect(costOf(architectureOf([compute('fn', {}, 'lambda')]), resultOf()).lines.map(({ unit }) => unit)).toEqual(['function'])
  })

  it('AC-3 노드가 뜨기 시작하면 오르고, 다 떠도 그대로이고, 사라지면 내린다', () => {
    // 처음에는 파드 넷이 노드 하나를 채운다. 초당 1,000 이 와서 파드 여덟까지 늘고, 노드 하나를 더 부른다(뜨는 시간 10초)
    const autoscale = { ...PRODUCTS.eks.settings.autoscale, ...OLD_LIFECYCLE, enabled: true, min: 1, max: 8, interval: 1, scaleDownWait: 0, startupTime: 1 }
    const busy: Architecture = {
      duration: 300,
      regions: seoulOnly(clusterWith({ callInterval: 1, startupTime: 10, emptyWait: 5 })),
      elements: [source('user', 1000), compute('api', { ...HUNDRED, count: 4, autoscale })],
      connections: [connect('user', 'api')],
    }
    const quiet = { ...busy, elements: [source('user', 1), busy.elements[1]] }

    const first = createState(busy)
    const calling = run(busy, 5 * ONE_SECOND, first)
    const grown = run(busy, 20 * ONE_SECOND, calling)
    const shrunk = run(quiet, 60 * ONE_SECOND, grown)
    expect([first, calling, grown, shrunk].map((state) => clusterOf(readResult(state)).nodes.map(({ up }) => up))).toEqual([[true], [true, false], [true, true], [true]])
    // 노드 하나 0.10 + 0.1003, 둘 0.10 + 2 × 0.1003
    expect([costAt(busy, first), costAt(busy, calling), costAt(busy, grown), costAt(quiet, shrunk)].map(({ hourly }) => Number(hourly.toFixed(9)))).toEqual([0.2003, 0.3006, 0.3006, 0.2003])
  })

  it('AC-4 인스턴스 종류를 바꾸면 노드의 값이 그 인스턴스의 것이 된다', () => {
    const hourlyWith = (cluster: ClusterSettings) => costOf(architectureOf([compute('api')], cluster), resultOf({}, 3)).hourly
    expect(hourlyWith(clusterWith({ instanceType: 'm7g.large' }))).toBeCloseTo(0.4009, 12) // 0.10 + 3 × 0.1003
    expect(hourlyWith(clusterWith({ instanceType: 'r7g.large' }))).toBeCloseTo(0.4876, 12) // 0.10 + 3 × 0.1292
    expect(hourlyWith(clusterWith({ instanceType: 'm7g.2xlarge' }))).toBeCloseTo(1.3036, 12) // 0.10 + 3 × 0.4012
  })
})

describe('SPEC-013 비용 보기 — 쓴 만큼 내는 것', () => {
  const FUNCTION = compute('fn', {}, 'lambda')

  it('AC-5 ALB 는 초당 처리한 요청 × 10KB 로 LCU 를 센다. 거절한 것은 세지 않는다', () => {
    // 초당 150 × 3,600초 × 10KB = 5.4GB → 5.4 LCU. 0.0225 + 5.4 × 0.008
    const cost = costOf(architectureOf([loadBalancer('alb', 150)]), resultOf({ alb: { incoming: 400, outgoing: 150 } }))
    expect(cost.lines).toEqual([
      { id: 'alb', unit: 'loadBalancer', hourly: expect.closeTo(0.0657, 12), basePrice: 0.0225, lcu: expect.closeTo(5.4, 12), requestKilobytes: 10 },
    ])
  })

  it('AC-5 Lambda 는 초당 처리한 요청으로 요청 수와 GB-초를 센다', () => {
    // 초당 120 × 3,600초 = 432,000건 → 0.0864, 432,000 × 0.5GB × 0.2초 = 43,200 GB-초 → 0.72000144
    const cost = costOf(architectureOf([FUNCTION]), resultOf({ fn: { incoming: 300, outgoing: 120, serviceTime: 0.2 } }))
    expect(cost.lines).toEqual([{ id: 'fn', unit: 'function', hourly: expect.closeTo(0.80640144, 12), perSecond: 120, gigabytes: 0.5, seconds: 0.2 }])
  })

  it('AC-5 Lambda 의 시간은 자기 일에 호출한 뒤 요소를 기다린 시간을 더한 것이다. 큐에 넣는 것과 대기열에서 기다린 것은 들지 않는다', () => {
    // 모두 자기 일 0.2초이고 초당 10건이 온다. 외부 API 는 2초 걸린다
    const lambda = (id: string, count = 1000) => compute(id, { count, workTime: 0.2 }, 'lambda')
    const architecture: Architecture = {
      ...architectureOf([
        ...['alone', 'calls', 'cutOff', 'enqueues', 'crowded'].map((id) => source(`s-${id}`, 10)),
        lambda('alone'),
        lambda('calls'),
        lambda('cutOff'),
        lambda('enqueues'),
        lambda('crowded', 1), // 초당 5건까지라 나머지는 대기열에서 기다린다
        externalApi('ai', { workTime: 2 }),
        queue('q'),
      ]),
      connections: [
        ...['alone', 'calls', 'cutOff', 'enqueues', 'crowded'].map((id) => connect(`s-${id}`, id)),
        connect('calls', 'ai', { timeout: 30 }),
        connect('cutOff', 'ai', { timeout: 1 }),
        connect('enqueues', 'q'),
      ],
    }
    const result = readResult(run(architecture, 60 * ONE_SECOND))
    expect(result.elements.get('crowded')?.responseTime).toBeGreaterThan(1)

    const functions = costOf(architecture, result).lines.flatMap((line) => (line.unit === 'function' ? [[line.id, line.perSecond, line.seconds, line.hourly]] : []))
    // 초당 10건은 시간당 36,000건 → 0.0072, 거기에 36,000 × 0.5GB × 시간 × 0.0000166667
    expect(functions).toEqual([
      ['alone', 10, 0.2, expect.closeTo(0.06720012, 9)], // 3,600 GB-초
      ['calls', 10, expect.closeTo(2.2, 9), expect.closeTo(0.66720132, 9)], // 39,600 GB-초
      ['cutOff', 10, expect.closeTo(1.2, 9), expect.closeTo(0.36720072, 9)], // 타임아웃 1초에서 끊는다. 21,600 GB-초
      ['enqueues', 10, 0.2, expect.closeTo(0.06720012, 9)],
      ['crowded', expect.closeTo(5, 9), 0.2, expect.closeTo(0.03360006, 9)], // 처리한 5건만. 1,800 GB-초
    ])
  })

  it('AC-5 SQS 는 초당 넣은 메시지마다 요청 셋이다. 꺼내 간 양은 세지 않는다', () => {
    // 초당 300 × 3 × 3,600초 = 3,240,000건 → 1.296
    const cost = costOf(architectureOf([queue('q')]), resultOf({ q: { incoming: 300, outgoing: 80 } }))
    expect(cost.lines).toEqual([{ id: 'q', unit: 'queue', hourly: expect.closeTo(1.296, 12), perSecond: 300, requestsPerMessage: 3 }])
  })

  it('AC-5 양이 0 이면 그 몫이 0 이고 줄은 남는다. 멈춘 동안 놓아 결과에 없는 요소도 양이 0 이다', () => {
    const architecture = architectureOf([loadBalancer('alb', 150), FUNCTION, queue('q')])
    const idle = [['alb', 0.0225], ['fn', 0], ['q', 0]]
    expect(pricesOf(costOf(architecture, resultOf({ alb: {}, fn: {}, q: {} })))).toEqual(idle)
    expect(pricesOf(costOf(architecture, resultOf()))).toEqual(idle)
  })

  it('AC-6 사용자와 외부 API 는 줄이 없고 합이 0 이다', () => {
    const flow = { incoming: 500, outgoing: 500 }
    expect(costOf(architectureOf([source('user', 500), externalApi('ai')]), resultOf({ user: flow, ai: flow }))).toEqual({ lines: [], hourly: 0, monthly: 0 })
  })
})

describe('SPEC-013 비용 보기 — 합', () => {
  it('AC-7 합은 줄의 값을 더한 것이고 한 달은 시간당 × 730 이다', () => {
    const { hourly, monthly } = costOf(architectureOf([db('small'), db('large', {}, 'rdsLarge')]), resultOf())
    expect(hourly).toBeCloseTo(0.5708, 12) // 0.102 + 0.4688
    expect(monthly).toBeCloseTo(416.684, 9)
  })

  // 수는 스펙 "기준 예시의 값"의 손 계산에서 옮긴다. 계산이 달라져 깨지면 스펙의 표를 다시 풀어 함께 고친다
  describe('AC-8 기준 예시 "큐로 나눈 비동기 작업"의 값이 손으로 계산한 값과 같다', () => {
    const { architecture } = exampleById('asyncQueue')

    it('처음 상태(시각 0, 흐름이 없다)', () => {
      const cost = costAt(architecture, createState(architecture))
      expect(pricesOf(cost)).toEqual([['alb', 0.0225], [null, 0.5012], ['cache', 0.192], ['db', 0.102], ['queue', 0], ['worker', 0]])
      expect(cost.hourly).toBeCloseTo(0.8177, 9)
      expect(cost.monthly).toBeCloseTo(596.921, 6)
    })

    it('처음 트래픽(초당 500)이 흐를 때', () => {
      const cost = costAt(architecture, run(architecture, 60 * ONE_SECOND))
      expect(pricesOf(cost)).toEqual([['alb', 0.1665], [null, 0.5012], ['cache', 0.192], ['db', 0.102], ['queue', 0.0432], ['worker', 0.6072012]])
      expect(cost.hourly).toBeCloseTo(1.6121012, 9)
      expect(cost.monthly).toBeCloseTo(1176.833876, 6)
    })
  })
})
