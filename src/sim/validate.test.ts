// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createConnection, DURATIONS, isInRegion, KINDS, POD_SCALE_METHODS, SHAPES, type Architecture, type AutoscaleSettings, type Connection, type Kind, type PodRequests, type Region, type RegionCode, type SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { createElement, seoulOnly, type ProductId } from './products'
import { DEFAULT_HEALTH_CHECK, type Outage } from './failover'
import { dns, withNodes } from './testing'
import { validateArchitecture, warningsOf, type Problem } from './validate'

// 종류마다 아무 제품 하나. 짝 검사는 종류만 본다
const PRODUCT_OF_KIND: Record<Kind, ProductId> = {
  source: 'user',
  loadBalancer: 'alb',
  compute: 'eks',
  queue: 'sqs',
  cache: 'elasticache',
  db: 'rdsSmall',
  externalApi: 'externalAi',
  dns: 'route53',
}

// 스펙 "이을 수 있는 짝" 표 그대로
const ALLOWED: Record<Kind, readonly Kind[]> = {
  source: ['loadBalancer', 'compute', 'dns'],
  loadBalancer: ['loadBalancer', 'compute'],
  compute: ['loadBalancer', 'compute', 'cache', 'db', 'externalApi', 'queue'],
  cache: ['db'],
  queue: ['compute'],
  db: [],
  externalApi: [],
  dns: ['loadBalancer', 'compute'],
}

function elementOf(kind: Kind, id: string): SimElement {
  return createElement(PRODUCT_OF_KIND[kind], { id, name: id, x: 0, y: 0 })
}

function problem(code: Problem['code'], target: Problem['target'], id: string | null, field: string | null = null): Problem {
  return { code, target, id, field }
}

// 기준 예시의 요소 하나를 고친다
function withElement(id: string, change: (element: SimElement) => SimElement): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    elements: BASELINE_ARCHITECTURE.elements.map((element) => (element.id === id ? change(element) : element)),
  }
}

// 기준 예시의 연결 하나를 고친다
function withConnection(id: string, change: Partial<Connection>): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    connections: BASELINE_ARCHITECTURE.connections.map((connection) =>
      connection.id === id ? { ...connection, ...change } : connection,
    ),
  }
}

// 기준 예시에 연결을 더한다
function withExtraConnections(...connections: readonly Connection[]): Architecture {
  return { ...BASELINE_ARCHITECTURE, connections: [...BASELINE_ARCHITECTURE.connections, ...connections] }
}

const PAIRS = KINDS.flatMap((from) => KINDS.map((to) => [from, to] as const))

describe('SPEC-001 흐름 계산 — 검사', () => {
  it('AC-1 기준 예시가 검사를 통과한다', () => {
    expect(validateArchitecture(BASELINE_ARCHITECTURE)).toEqual([])
  })

  describe('이을 수 있는 짝', () => {
    it.each(PAIRS)('AC-3 %s → %s 연결은 "이을 수 있는 짝" 표에 있을 때만 통과한다', (fromKind, toKind) => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [elementOf(fromKind, 'a'), elementOf(toKind, 'b')],
        connections: [createConnection('c1', 'a', 'b')],
      }
      const expected = ALLOWED[fromKind].includes(toKind) ? [] : [problem('pairNotAllowed', 'connection', 'c1')]
      expect(validateArchitecture(architecture)).toEqual(expected)
    })

    it('AC-3 자기 자신으로 가는 연결을 문제로 알려 준다', () => {
      const architecture = withExtraConnections(createConnection('self', 'api', 'api'))
      expect(validateArchitecture(architecture)).toEqual([problem('selfConnection', 'connection', 'self')])
    })

    it('AC-3 같은 앞·뒤 짝의 두 번째 연결을 문제로 알려 준다', () => {
      const architecture = withExtraConnections(createConnection('again', 'api', 'cache'))
      expect(validateArchitecture(architecture)).toEqual([problem('duplicateConnection', 'connection', 'again')])
    })

    it('AC-3 방향이 반대인 연결은 같은 짝이 아니다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [elementOf('compute', 'a'), elementOf('compute', 'b')],
        connections: [createConnection('c1', 'a', 'b'), createConnection('c2', 'b', 'a')],
      }
      expect(validateArchitecture(architecture).map((found) => found.code)).not.toContain('duplicateConnection')
    })
  })

  describe('순환', () => {
    it('AC-4 두 요소가 서로 부르면 순환을 이루는 연결 둘을 알려 준다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [elementOf('source', 'user'), elementOf('compute', 'a'), elementOf('compute', 'b')],
        connections: [
          createConnection('in', 'user', 'a'),
          createConnection('ab', 'a', 'b'),
          createConnection('ba', 'b', 'a'),
        ],
      }
      expect(validateArchitecture(architecture)).toEqual([
        problem('cycle', 'connection', 'ab'),
        problem('cycle', 'connection', 'ba'),
      ])
    })

    it('AC-4 호출 셋이 도는 순환은 그 연결 셋만 알려 준다', () => {
      // ALB → API 서버 → 다른 로드 밸런서 → ALB
      const architecture: Architecture = {
        ...withExtraConnections(createConnection('back', 'api', 'lb2'), createConnection('loop', 'lb2', 'alb')),
        elements: [...BASELINE_ARCHITECTURE.elements, elementOf('loadBalancer', 'lb2')],
      }
      const problems = validateArchitecture(architecture)
      expect(problems).toEqual([
        problem('cycle', 'connection', 'c2'),
        problem('cycle', 'connection', 'back'),
        problem('cycle', 'connection', 'loop'),
      ])
    })

    it('AC-4 넣기·꺼내기가 섞인 순환도 알려 준다', () => {
      // API 서버 ┄▶ 큐 ┄▶ 작업 처리 ─▶ API 서버
      const architecture = withExtraConnections(createConnection('back', 'worker', 'api'))
      expect(validateArchitecture(architecture)).toEqual([
        problem('cycle', 'connection', 'c5'),
        problem('cycle', 'connection', 'c6'),
        problem('cycle', 'connection', 'back'),
      ])
    })
  })

  describe('설정값의 범위', () => {
    it.each([
      ['share', -0.1],
      ['share', 1.01],
      ['timeout', 0.09],
      ['timeout', 60.1],
      ['retries', -1],
      ['retries', 6],
      ['retries', 1.5],
      ['share', Number.NaN],
      ['timeout', Number.POSITIVE_INFINITY],
    ] as const)('AC-5 연결의 %s 가 %s 이면 그 연결과 값 이름을 알려 준다', (field, value) => {
      const architecture = withConnection('c3', { [field]: value })
      expect(validateArchitecture(architecture)).toEqual([problem('outOfRange', 'connection', 'c3', field)])
    })

    it.each([
      ['share', 0],
      ['share', 1],
      ['timeout', 0.1],
      ['timeout', 60],
      ['retries', 0],
      ['retries', 5],
    ] as const)('AC-5 연결의 %s 가 경계값 %s 이면 통과한다', (field, value) => {
      expect(validateArchitecture(withConnection('c3', { [field]: value }))).toEqual([])
    })

    it('AC-5 적중률이 1 을 넘으면 캐시와 값 이름을 알려 준다', () => {
      const architecture = withElement('cache', (element) =>
        element.kind === 'cache' ? { ...element, settings: { ...element.settings, hitRate: 1.2 } } : element,
      )
      expect(validateArchitecture(architecture)).toEqual([problem('outOfRange', 'element', 'cache', 'hitRate')])
    })

    it('AC-5 적중률 0 과 1 은 통과한다', () => {
      for (const hitRate of [0, 1]) {
        const architecture = withElement('cache', (element) =>
          element.kind === 'cache' ? { ...element, settings: { ...element.settings, hitRate } } : element,
        )
        expect(validateArchitecture(architecture)).toEqual([])
      }
    })

    // 종류마다 0 이상이어야 하는 값을 -1 로 바꾼다
    it.each([
      ['user', 'requestsPerSecond'],
      ['alb', 'limit'],
      ['api', 'count'],
      ['api', 'concurrency'],
      ['api', 'workTime'],
      ['queue', 'maxWait'],
      ['cache', 'limit'],
      ['cache', 'workTime'],
      ['db', 'concurrency'],
      ['db', 'workTime'],
      ['ai', 'limitPerMinute'],
      ['ai', 'workTime'],
    ] as const)('AC-5 요소 %s 의 %s 가 0 보다 작으면 그 요소와 값 이름을 알려 준다', (id, field) => {
      const architecture = withElement(id, (element) => ({
        ...element,
        ...settingsChanged(element, field, -1),
      }))
      expect(validateArchitecture(architecture)).toEqual([problem('outOfRange', 'element', id, field)])
    })

    // 개수를 세는 값은 정수만(SPEC-001 2026-12-21, SPEC-003 #61). 초당 한도·시간 같은 그 밖의 수는 소수도 받는다
    it.each([
      ['api', 'count'],
      ['api', 'concurrency'],
      ['db', 'concurrency'],
    ] as const)('AC-5 요소 %s 의 %s 가 정수가 아니면(2.5) 그 요소와 값 이름을 알려 준다', (id, field) => {
      const architecture = withElement(id, (element) => ({ ...element, ...settingsChanged(element, field, 2.5) }))
      expect(validateArchitecture(architecture)).toEqual([problem('outOfRange', 'element', id, field)])
    })

    it('AC-5 초당 한도·자기 일 시간은 소수도 통과한다', () => {
      const architecture = withElement('cache', (element) =>
        element.kind === 'cache' ? { ...element, settings: { ...element.settings, limit: 1500.5, workTime: 0.0025 } } : element,
      )
      expect(validateArchitecture(architecture)).toEqual([])
    })

    it('AC-5 설정값 0 은 통과한다', () => {
      const architecture = withElement('user', (element) =>
        element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond: 0 } } : element,
      )
      expect(validateArchitecture(architecture)).toEqual([])
    })

    it.each([
      ['targetUtilization', 1.5],
      ['targetUtilization', -0.1],
      ['min', -1],
      ['max', -1],
      ['interval', -1],
      ['startupTime', -1],
      ['min', 1.5],
      ['max', 10.5],
    ] as const)('AC-5 자동 확장의 %s 가 %s 이면 autoscale 아래 값 이름으로 알려 준다', (field, value) => {
      // 최대가 -1 이면 최소보다 작다는 문제도 함께 나온다
      const architecture = withAutoscale({ [field]: value })
      expect(validateArchitecture(architecture)).toContainEqual(
        problem('outOfRange', 'element', 'api', `autoscale.${field}`),
      )
    })

    it('자동 확장의 최소가 최대보다 크면 알려 준다', () => {
      const architecture = withAutoscale({ min: 10, max: 5 })
      expect(validateArchitecture(architecture)).toEqual([problem('minAboveMax', 'element', 'api', 'autoscale.min')])
    })

    it('자동 확장의 최소와 최대가 같으면 통과한다', () => {
      expect(validateArchitecture(withAutoscale({ min: 5, max: 5 }))).toEqual([])
    })
  })

  describe('SPEC-005 모양과 시험 길이', () => {
    // 파일·저장소에서 온 값처럼 타입이 막지 못한 값을 만든다
    function withText(from: string, to: string): Architecture {
      return JSON.parse(JSON.stringify(BASELINE_ARCHITECTURE).replace(from, to))
    }

    it('AC-6 넷 밖의 모양을 발생원과 값 이름으로 알려 준다', () => {
      expect(validateArchitecture(withText('"flat"', '"wave"'))).toEqual([problem('unknownShape', 'element', 'user', 'shape')])
    })

    it.each(SHAPES)('AC-6 모양 %s 는 통과한다', (shape) => {
      expect(validateArchitecture(withText('"flat"', `"${shape}"`))).toEqual([])
    })

    it.each([0, 299, 301, 3600, Number.NaN])('AC-6 시험 길이 %d 초는 아키텍처의 문제로 알려 준다', (duration) => {
      // 배포의 시작이 그 길이를 넘는 것은 요소의 문제로 따로 알린다(SPEC-024)
      expect(validateArchitecture({ ...BASELINE_ARCHITECTURE, duration }).filter(({ target }) => target === 'architecture')).toEqual([
        { code: 'unknownDuration', target: 'architecture', id: null, field: 'duration' },
      ])
    })

    it.each(DURATIONS)('AC-6 시험 길이 %d 초는 통과한다', (duration) => {
      expect(validateArchitecture({ ...BASELINE_ARCHITECTURE, duration })).toEqual([])
    })
  })

  describe('SPEC-006 노드 설정', () => {
    it.each([
      ['min', 0],
      ['min', 1.5],
      ['max', 101],
      ['max', 10.5],
      ['startupTime', -1],
      ['startupTime', Number.POSITIVE_INFINITY],
      ['startupTime', Number.NaN],
    ] as const)('AC-11 노드의 %s 가 %s 이면 nodes 아래 값 이름으로 알려 준다', (field, value) => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { [field]: value }))).toEqual([problem('outOfRange', 'architecture', null, `nodes.${field}`)])
    })

    // 최소·최대가 저마다 범위 밖이면서 서로 어긋나면 두 문제가 함께 나온다
    it.each([
      ['min', 101],
      ['max', 0],
    ] as const)('AC-11 노드의 %s 가 %s 이면 범위와 최소 > 최대를 함께 알려 준다', (field, value) => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { [field]: value }))).toEqual([
        problem('outOfRange', 'architecture', null, `nodes.${field}`),
        problem('nodeMinAboveMax', 'architecture', null, 'nodes.min'),
      ])
    })

    it('AC-11 노드 최소가 최대보다 크면 자동 확장의 것과 다른 문제로 알려 준다', () => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { min: 5, max: 4 }))).toEqual([problem('nodeMinAboveMax', 'architecture', null, 'nodes.min')])
    })

    it.each([
      { min: 1, max: 1, startupTime: 0 },
      { min: 100, max: 100, startupTime: 0.5 },
    ])('AC-11 경계값 %o 은 통과한다', (nodes) => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, nodes))).toEqual([])
    })

    it('파드 최대가 노드 최대까지 놓이는 수보다 커도 문제가 아니다(걸리는 것을 보는 것이 목적이다)', () => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { max: 2 }))).toEqual([])
    })
  })

  describe('SPEC-012 요청량', () => {
    const withRequests = (change: Partial<PodRequests>): Architecture => ({
      ...BASELINE_ARCHITECTURE,
      elements: BASELINE_ARCHITECTURE.elements.map((element) =>
        element.id === 'api' && element.kind === 'compute' ? { ...element, settings: { ...element.settings, requests: { ...element.settings.requests, ...change } } } : element,
      ),
    })

    it.each([
      ['cpu', 9],
      ['cpu', 8001],
      ['cpu', 100.5],
      ['memory', 15],
      ['memory', 32_769],
      ['memory', Number.NaN],
    ] as const)('AC-2 요청량의 %s 가 %s 이면 requests 아래 값 이름으로 알려 준다', (field, value) => {
      expect(validateArchitecture(withRequests({ [field]: value }))).toEqual([problem('outOfRange', 'element', 'api', `requests.${field}`)])
    })

    it('AC-2 경계값은 통과하고, 줄 수 있는 양보다 커도 문제가 아니다(놓이지 않는 것을 보는 것이 목적이다)', () => {
      for (const requests of [{ cpu: 10, memory: 16 }, { cpu: 8000, memory: 32_768 }]) expect(validateArchitecture(withRequests(requests))).toEqual([])
    })
  })

  describe('SPEC-008 확장 방식의 값', () => {
    it.each([
      ['perPod', 0],
      ['perPod', 10_001],
      ['perPod', 2.5],
      ['wakeInterval', 0.5],
      ['wakeInterval', 601],
      ['scaleDownWait', -1],
      ['scaleDownWait', 3601],
      ['scaleDownWait', Number.NaN],
    ] as const)('AC-21 자동 확장의 %s 가 %s 이면 방식과 상관없이 autoscale 아래 값 이름으로 알려 준다', (field, value) => {
      for (const method of POD_SCALE_METHODS) {
        expect(validateArchitecture(withAutoscale({ method, [field]: value }))).toEqual([problem('outOfRange', 'element', 'api', `autoscale.${field}`)])
      }
    })

    it.each([
      ['callInterval', 0.5],
      ['callInterval', 601],
      ['emptyWait', -1],
      ['emptyWait', 3601],
    ] as const)('AC-21 노드의 %s 가 %s 이면 nodes 아래 값 이름으로 알려 준다', (field, value) => {
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { [field]: value }))).toEqual([problem('outOfRange', 'architecture', null, `nodes.${field}`)])
    })

    it('AC-21 경계값은 통과한다', () => {
      expect(validateArchitecture(withAutoscale({ perPod: 1, wakeInterval: 1, scaleDownWait: 0 }))).toEqual([])
      expect(validateArchitecture(withAutoscale({ perPod: 10_000, wakeInterval: 600, scaleDownWait: 3600 }))).toEqual([])
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { callInterval: 1, emptyWait: 0 }))).toEqual([])
      expect(validateArchitecture(withNodes(BASELINE_ARCHITECTURE, { callInterval: 600, emptyWait: 3600 }))).toEqual([])
    })

    it('AC-9 파드 최소 0 은 사용률 기준이면 자동 확장이 꺼져 있어도 문제이고, 큐 기준이면 통과한다', () => {
      for (const enabled of [true, false]) {
        expect(validateArchitecture(withAutoscale({ enabled, method: 'utilization', min: 0 }))).toEqual([
          problem('podMinZero', 'element', 'api', 'autoscale.min'),
        ])
        expect(validateArchitecture(withAutoscale({ enabled, method: 'queue', min: 0 }))).toEqual([])
      }
      expect(validateArchitecture(withAutoscale({ method: 'utilization', min: 1 }))).toEqual([])
    })

    it('AC-9 음수인 파드 최소는 범위 문제 하나로만 알린다', () => {
      expect(validateArchitecture(withAutoscale({ min: -1 }))).toEqual([problem('outOfRange', 'element', 'api', 'autoscale.min')])
    })
  })

  describe('스펙이 문제로 보지 않는 것', () => {
    it('아무 데도 이어지지 않은 요소는 문제가 아니다', () => {
      const architecture: Architecture = {
        ...BASELINE_ARCHITECTURE,
        elements: [...BASELINE_ARCHITECTURE.elements, elementOf('db', 'alone')],
      }
      expect(validateArchitecture(architecture)).toEqual([])
    })

    it('발생원이 없는 아키텍처는 문제가 아니다', () => {
      const architecture: Architecture = {
        duration: 300,
        regions: seoulOnly(),
        elements: [elementOf('compute', 'a'), elementOf('db', 'b')],
        connections: [createConnection('c1', 'a', 'b')],
      }
      expect(validateArchitecture(architecture)).toEqual([])
      expect(validateArchitecture({ duration: 300, regions: seoulOnly(), elements: [], connections: [] })).toEqual([])
    })
  })

  describe('계산이 믿고 돌기 위한 것', () => {
    it('겹치는 요소 id 는 두 번째 요소를 문제로 알려 준다', () => {
      const architecture: Architecture = {
        ...BASELINE_ARCHITECTURE,
        elements: [...BASELINE_ARCHITECTURE.elements, elementOf('db', 'db')],
      }
      expect(validateArchitecture(architecture)).toEqual([problem('duplicateId', 'element', 'db')])
    })

    it('겹치는 연결 id 는 두 번째 연결을 문제로 알려 준다', () => {
      const architecture = withExtraConnections(createConnection('c1', 'worker', 'db'))
      expect(validateArchitecture(architecture)).toEqual([problem('duplicateId', 'connection', 'c1')])
    })

    it('없는 요소를 가리키는 연결은 앞·뒤 값 이름과 함께 알려 준다', () => {
      const architecture = withExtraConnections(
        createConnection('toNowhere', 'api', 'ghost'),
        createConnection('fromNowhere', 'ghost', 'api'),
      )
      expect(validateArchitecture(architecture)).toEqual([
        problem('unknownElement', 'connection', 'toNowhere', 'to'),
        problem('unknownElement', 'connection', 'fromNowhere', 'from'),
      ])
    })
  })
})

// 요소의 설정값 하나를 바꾼다. 종류를 좁힌 뒤에만 바꿀 수 있어서 종류마다 나눈다
function settingsChanged(element: SimElement, field: string, value: number): SimElement {
  const change = { [field]: value }
  switch (element.kind) {
    case 'source':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'loadBalancer':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'compute':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'queue':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'cache':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'db':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'externalApi':
      return { ...element, settings: { ...element.settings, ...change } }
    case 'dns':
      throw new Error('Route 53 에는 수인 설정값이 없다')
  }
}

// API 서버(EKS)의 자동 확장 값을 바꾼다
function withAutoscale(change: Partial<AutoscaleSettings>): Architecture {
  return withElement('api', (element) => {
    if (element.kind !== 'compute' || element.settings.autoscale === null) return element
    return { ...element, settings: { ...element.settings, autoscale: { ...element.settings.autoscale, ...change } } }
  })
}

describe('SPEC-018 리전 여럿 — 검사', () => {
  const [seoul] = BASELINE_ARCHITECTURE.regions
  const regionsOf = (...codes: readonly RegionCode[]): readonly Region[] => codes.map((code, index) => ({ ...seoul, id: `r${index}`, code }))
  const withRegions = (regions: readonly Region[]): Architecture => ({ ...BASELINE_ARCHITECTURE, regions })

  it('리전은 하나에서 셋까지다', () => {
    expect(validateArchitecture(withRegions(regionsOf('ap-northeast-2', 'us-east-1', 'eu-central-1')))).toEqual([])
    expect(validateArchitecture(withRegions(regionsOf('ap-northeast-2', 'us-east-1', 'eu-central-1', 'ap-northeast-1')))).toEqual([problem('regionCount', 'architecture', null, 'regions')])
    expect(validateArchitecture({ ...withRegions([]), elements: [], connections: [] })).toEqual([problem('regionCount', 'architecture', null, 'regions')])
  })

  it('한 문서에서 같은 코드나 같은 id 를 두 번 쓰지 않는다', () => {
    const [first, second] = regionsOf('ap-northeast-2', 'us-east-1')
    for (const repeated of [{ ...second, code: first.code }, { ...second, id: first.id }]) {
      expect(validateArchitecture(withRegions([first, repeated]))).toEqual([problem('duplicateRegion', 'architecture', null, 'regions')])
    }
  })

  it('요소가 가리키는 리전이 없으면 문제다. 틀 밖의 것은 리전이 없어 보지 않는다', () => {
    const inside = BASELINE_ARCHITECTURE.elements.filter(isInRegion).map(({ id }) => id)
    expect(validateArchitecture(withRegions([{ ...seoul, id: 'r7' }]))).toEqual(inside.map((id) => problem('unknownRegion', 'element', id, 'region')))
  })

  it('클러스터의 값은 어느 리전의 것이든 본다', () => {
    const [first, second] = regionsOf('ap-northeast-2', 'us-east-1')
    const broken = { ...second, cluster: { nodes: { ...second.cluster.nodes, max: 101 } } }
    expect(validateArchitecture(withRegions([first, broken]))).toEqual([problem('outOfRange', 'architecture', null, 'nodes.max')])
  })
})

describe('SPEC-019 리전에 나누기 — 검사', () => {
  const TWO: readonly Region[] = [...seoulOnly(), { ...seoulOnly()[0], id: 'r1', code: 'us-east-1' }]
  const place = (id: string) => ({ id, name: id, x: 0, y: 0 })
  const split = (...connections: readonly Connection[]): Architecture => ({
    duration: 300,
    regions: TWO,
    elements: [createElement('user', place('user')), createElement('route53', place('dns')), createElement('route53', place('dns2')), createElement('alb', place('alb')), createElement('eks', place('api')), createElement('alb', place('far'), 'r1')],
    connections,
  })
  const [IN, SEOUL, FAR] = [createConnection('in', 'user', 'dns'), createConnection('seoul', 'dns', 'alb'), createConnection('far', 'dns', 'far')]

  it('AC-2 나가는 연결은 리전마다 하나까지다. 같은 리전의 다른 요소로 가는 두 번째가 문제다', () => {
    expect(validateArchitecture(split(IN, SEOUL, FAR))).toEqual([])
    expect(validateArchitecture(split(IN, SEOUL, FAR, createConnection('again', 'dns', 'api')))).toEqual([problem('regionTaken', 'connection', 'again')])
    // 다른 Route 53 에서 가는 것은 따로 센다
    expect(validateArchitecture(split(IN, SEOUL, createConnection('other', 'dns2', 'api')))).toEqual([])
  })

  it('가중치는 0~255 의 정수다', () => {
    const weighing = (weight: number) => validateArchitecture(split(IN, { ...SEOUL, weight }))
    for (const weight of [0, 100, 255]) expect(weighing(weight)).toEqual([])
    for (const weight of [-1, 256, 1.5, Number.NaN]) expect(weighing(weight)).toEqual([problem('outOfRange', 'connection', 'seoul', 'weight')])
  })

  it('AC-3 나가는 연결이 없는 Route 53 을 문제로 알린다. 계산과 열기를 막지는 않는다', () => {
    expect(warningsOf(split(IN))).toEqual([{ code: 'emptyDns', elementId: 'dns' }, { code: 'emptyDns', elementId: 'dns2' }])
    expect(warningsOf(split(IN, SEOUL, createConnection('other', 'dns2', 'api')))).toEqual([])
    expect(validateArchitecture(split(IN))).toEqual([])
  })
})

describe('SPEC-020 리전 장애 — 검사', () => {
  const struck = (outage: Outage, duration = 300): Architecture => ({ ...BASELINE_ARCHITECTURE, duration, regions: BASELINE_ARCHITECTURE.regions.map((region) => ({ ...region, outage })) })

  it('AC-1 장애의 시작은 0 에서 시험 길이까지, 길이는 10초부터 또는 끝까지다', () => {
    for (const outage of [{ start: 0, length: 10 }, { start: 300, length: null }, { start: 60, length: 100_000 }]) expect(validateArchitecture(struck(outage))).toEqual([])
    expect(validateArchitecture(struck({ start: 600, length: 10 }, 600))).toEqual([])
    for (const start of [-1, 301, 0.5, Number.NaN]) expect(validateArchitecture(struck({ start, length: 10 }))).toEqual([problem('outOfRange', 'architecture', null, 'outage.start')])
    for (const length of [0, 9, 10.5, Infinity]) expect(validateArchitecture(struck({ start: 0, length }))).toEqual([problem('outOfRange', 'architecture', null, 'outage.length')])
  })

  it('상태 확인의 실패 임계값은 1~10 의 정수다', () => {
    const withThreshold = (threshold: number): Architecture => ({ ...BASELINE_ARCHITECTURE, elements: [...BASELINE_ARCHITECTURE.elements, dns('dns', { healthCheck: { ...DEFAULT_HEALTH_CHECK, threshold } })] })
    for (const threshold of [1, 10]) expect(validateArchitecture(withThreshold(threshold))).toEqual([])
    for (const threshold of [0, 11, 1.5]) expect(validateArchitecture(withThreshold(threshold))).toEqual([problem('outOfRange', 'element', 'dns', 'healthCheck.threshold')])
  })
})
