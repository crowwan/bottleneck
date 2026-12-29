// @vitest-environment node
// 예시 열의 구성 (SPEC-004 "예시 셋", SPEC-005 "예시 넷째", SPEC-008·SPEC-010·SPEC-012 "예시", SPEC-019 "예시 여덟째", SPEC-020 "예시 아홉째", SPEC-024 "예시 열째"). 돌렸을 때의 숫자는 examples-run.test.ts
import { describe, expect, it } from 'vitest'
import { isInRegion, type Architecture, type SimElement } from './architecture'
import { BASELINE_ARCHITECTURE } from './baseline'
import { BLANK_ARCHITECTURE, BLANK_NAMES, EXAMPLES, exampleById, type Example } from './examples'
import { isDeployment, PRODUCTS, seoulOnly } from './products'
import { nodesOf } from './testing'
import { validateArchitecture } from './validate'

// 연결을 "앞 이름(제품) → 뒤 이름(제품)" 글자로
function linksOf(architecture: Architecture): string[] {
  const byId = new Map(architecture.elements.map((element) => [element.id, element]))
  const label = (id: string) => {
    const element = byId.get(id)
    if (element === undefined) throw new Error(`없는 요소 ${id}`)
    return `${element.name}(${element.product})`
  }
  return architecture.connections.map((connection) => `${label(connection.from)} → ${label(connection.to)}`)
}

function elementNamed(example: Example, name: string): SimElement {
  const found = example.architecture.elements.find((element) => element.name === name)
  if (found === undefined) throw new Error(`${example.name} 에 ${name} 가 없다`)
  return found
}

// 요소에서 id 와 자리를 뺀 것(이름·제품·설정만 비교)
function withoutPlace({ name, product, kind, settings }: SimElement) {
  return { name, product, kind, settings }
}

describe('SPEC-004 저장과 예시 — 예시의 구성', () => {
  it('AC-16 예시는 열이고(넷째는 SPEC-005 AC-41, 다섯째는 SPEC-008 AC-32, 여섯째는 SPEC-010 "예시", 일곱째는 SPEC-012 AC-28, 여덟째는 SPEC-019 AC-14, 아홉째는 SPEC-020 AC-17, 열째는 SPEC-024 AC-21) 표의 순서·이름·한 줄 설명 그대로다', () => {
    expect(EXAMPLES.map(({ id, name, description }) => ({ id, name, description }))).toEqual([
      { id: 'apiDb', name: 'API 서버 + DB', description: '가장 단순한 구성. DB 가 먼저 찬다' },
      { id: 'cachedApi', name: '캐시를 둔 API', description: '캐시가 DB 로 가는 양을 줄인다' },
      { id: 'asyncQueue', name: '큐로 나눈 비동기 작업', description: '느린 외부 API 를 큐 뒤로' },
      { id: 'autoscaleApi', name: '자동 확장하는 API', description: '몰리면 늘어나는 동안 밀린다' },
      { id: 'idleWorker', name: '쉬다가 깨어나는 워커', description: '쌓이면 깨어나고 비우면 쉰다' },
      { id: 'sharedNodes', name: '노드를 나눠 쓰는 API 와 워커', description: '자리가 없어 노드를 기다린다' },
      { id: 'memoryWorker', name: '메모리가 먼저 차는 워커', description: 'CPU 는 남는데 노드가 는다' },
      { id: 'twoRegions', name: '두 리전에 나눈 서비스', description: '가중치 · 장애 조치로 바꿔 본다' },
      { id: 'regionOutage', name: '리전 하나가 죽는 서비스', description: '간격을 10초로 바꿔 다시 돌린다' },
      { id: 'rollingUpdate', name: '배포하는 동안의 서비스', description: 'maxUnavailable 을 0% 로 바꿔 다시 돌린다' },
    ])
  })

  it('AC-16 "API 서버 + DB" 는 사용자 → ALB → API 서버(EKS) → DB(RDS 작게) 다', () => {
    expect(linksOf(exampleById('apiDb').architecture)).toEqual([
      '사용자(user) → ALB(alb)',
      'ALB(alb) → API 서버(eks)',
      'API 서버(eks) → DB(rdsSmall)',
    ])
  })

  it('AC-16 "캐시를 둔 API" 는 사용자 → ALB → API 서버 → 캐시(ElastiCache) → DB 다', () => {
    expect(linksOf(exampleById('cachedApi').architecture)).toEqual([
      '사용자(user) → ALB(alb)',
      'ALB(alb) → API 서버(eks)',
      'API 서버(eks) → 캐시(elasticache)',
      '캐시(elasticache) → DB(rdsSmall)',
    ])
  })

  it('AC-16 "큐로 나눈 비동기 작업" 은 SPEC-001 의 기준 예시 그대로다', () => {
    expect(exampleById('asyncQueue').architecture).toEqual(BASELINE_ARCHITECTURE)
  })

  it('AC-16 첫 예시와 둘째 예시는 캐시만 다르다(같은 제품·같은 설정, 발생원의 처음 트래픽만 다름)', () => {
    const apiDb = exampleById('apiDb')
    const cachedApi = exampleById('cachedApi')
    for (const name of ['ALB', 'API 서버', 'DB']) {
      expect(withoutPlace(elementNamed(apiDb, name)), name).toEqual(withoutPlace(elementNamed(cachedApi, name)))
    }
    expect(elementNamed(apiDb, '사용자').product).toBe(elementNamed(cachedApi, '사용자').product)
    // API 서버는 기준 예시의 것과도 같다(파드 16)
    const baselineApi = BASELINE_ARCHITECTURE.elements.find((element) => element.id === 'api')
    expect(baselineApi && withoutPlace(baselineApi)).toEqual(withoutPlace(elementNamed(apiDb, 'API 서버')))
    // 연결 값(비율·타임아웃·재시도)은 모두 기본값으로 같다
    const values = (example: Example) => example.architecture.connections.map(({ share, timeout, retries }) => ({ share, timeout, retries }))
    expect(new Set(values(apiDb).concat(values(cachedApi)).map((value) => JSON.stringify(value)))).toEqual(
      new Set([JSON.stringify({ share: 1, timeout: 3, retries: 0 })]),
    )
  })

  it('AC-16 큐가 없는 예시의 요소는 왼쪽에서 오른쪽 한 줄에 놓인다(간격은 SPEC-016 의 정리가 정한다)', () => {
    for (const id of ['apiDb', 'cachedApi', 'autoscaleApi'] as const) {
      const elements = exampleById(id).architecture.elements
      expect(elements.map((element) => element.y), id).toEqual(elements.map(() => 0))
      expect(elements.map((element) => element.x), id).toEqual(elements.map(({ x }) => x).sort((a, b) => a - b))
    }
  })

  it('AC-20 예시는 모두 검사(SPEC-001)를 통과한다', () => {
    for (const example of EXAMPLES) expect(validateArchitecture(example.architecture), example.name).toEqual([])
  })

  it('AC-21 빈 캔버스는 요소·연결이 없고 이름은 "이름 없는 아키텍처"다', () => {
    expect(BLANK_ARCHITECTURE).toEqual({ duration: 300, regions: seoulOnly(), elements: [], connections: [] })
    expect(BLANK_NAMES.ko).toBe('이름 없는 아키텍처')
    expect(validateArchitecture(BLANK_ARCHITECTURE)).toEqual([])
  })
})

describe('SPEC-005 부하 테스트 — 예시 넷째의 구성', () => {
  const example = exampleById('autoscaleApi')

  it('"자동 확장하는 API" 는 사용자 → ALB → API 서버(EKS) → DB(RDS 크게) 다', () => {
    expect(linksOf(example.architecture)).toEqual(['사용자(user) → ALB(alb)', 'ALB(alb) → API 서버(eks)', 'API 서버(eks) → DB(rdsLarge)'])
  })

  it('AC-41 사용자의 모양은 "갑자기", 꼭대기는 초당 600, 시험 길이는 5분이다', () => {
    expect(elementNamed(example, '사용자').settings).toEqual({ requestsPerSecond: 600, shape: 'spike', location: 'korea' })
    expect(example.architecture.duration).toBe(300)
  })

  it('API 서버는 자동 확장이 켜져 있고 개수 3 말고는 EKS 기본값이다', () => {
    expect(elementNamed(example, 'API 서버').settings).toEqual({
      count: 3,
      concurrency: 8,
      workTime: 0.06,
      requests: { cpu: 450, memory: 1024 },
      autoscale: { ...PRODUCTS.eks.settings.autoscale, enabled: true, min: 2, max: 30, targetUtilization: 0.7, interval: 15, startupTime: 20, readyTime: 10, terminationTime: 5 },
      rollout: PRODUCTS.eks.settings.rollout,
    })
  })

  it('AC-1 앞의 예시 셋의 모양은 모두 "일정"이다', () => {
    for (const id of ['apiDb', 'cachedApi', 'asyncQueue'] as const) {
      expect(elementNamed(exampleById(id), '사용자').settings, id).toMatchObject({ shape: 'flat' })
    }
  })
})

describe('SPEC-008 확장 방식 설정 — 예시 다섯째의 구성', () => {
  const example = exampleById('idleWorker')

  it('AC-31 "쉬다가 깨어나는 워커" 는 사용자 → API 서버(EKS) → 큐(SQS) → 워커(EKS) → DB(RDS 크게) 다', () => {
    expect(linksOf(example.architecture)).toEqual(['사용자(user) → API 서버(eks)', 'API 서버(eks) → 큐(sqs)', '큐(sqs) → 워커(eks)', '워커(eks) → DB(rdsLarge)'])
  })

  it('AC-31 사용자의 모양은 "몰아서", 꼭대기는 초당 300, 시험 길이는 5분이다', () => {
    expect(elementNamed(example, '사용자').settings).toEqual({ requestsPerSecond: 300, shape: 'burst', location: 'korea' })
    expect(example.architecture.duration).toBe(300)
  })

  it('AC-31 워커는 큐에 쌓인 것 기준·개수 0·파드 최대 8 이고 나머지는 그 방식과 EKS 의 기본값이다', () => {
    expect(elementNamed(example, '워커').settings).toEqual({
      count: 0,
      concurrency: 8,
      workTime: 0.06,
      requests: { cpu: 450, memory: 1024 },
      autoscale: {
        enabled: true,
        method: 'queue',
        min: 0,
        max: 8,
        targetUtilization: 0.7,
        perPod: 5,
        interval: 15,
        wakeInterval: 30,
        step: 'double',
        scaleDownWait: 300,
        startupTime: 20,
        readyTime: 10,
        terminationTime: 5,
      },
      rollout: PRODUCTS.eks.settings.rollout,
    })
  })
})

describe('SPEC-006 클러스터 펼쳐 보기 — 예시의 노드 설정', () => {
  it('SPEC-010 예시의 클러스터는 노드 기본값이고, 다섯째는 노드 최소 3(워커가 놓일 빈 노드 하나)·노드 최대 20(둘을 더한 것), 열째는 노드 최소 3(배포가 더 띄울 파드의 자리)이다. EKS 는 다섯째와 여섯째만 둘이다(여덟째와 아홉째는 리전마다 하나)', () => {
    const DEFAULT_NODES = { method: 'karpenter', instanceType: 'm7g.large', min: 1, max: 10, callInterval: 1, startupTime: 60, emptyWait: 0 }
    for (const { id, architecture } of EXAMPLES) {
      const changed = id === 'idleWorker' ? { min: 3, max: 20 } : id === 'rollingUpdate' ? { min: 3 } : {}
      expect(nodesOf(architecture), id).toEqual({ ...DEFAULT_NODES, ...changed })
      expect(architecture.elements.filter(isDeployment), id).toHaveLength(['idleWorker', 'sharedNodes', 'twoRegions', 'regionOutage'].includes(id) ? 2 : 1)
    }
  })
})

describe('SPEC-010 클러스터 하나에 워크로드 여럿 — 예시 여섯째의 구성', () => {
  const example = exampleById('sharedNodes')

  it('AC-40 "노드를 나눠 쓰는 API 와 워커" 는 사용자 → ALB → api(EKS) → 큐(SQS) → worker(EKS) 다', () => {
    expect(linksOf(example.architecture)).toEqual(['사용자(user) → ALB(alb)', 'ALB(alb) → api(eks)', 'api(eks) → 큐(sqs)', '큐(sqs) → worker(eks)'])
  })

  it('AC-40 사용자의 모양은 "갑자기", 꼭대기는 초당 500, 시험 길이는 5분이다', () => {
    expect(elementNamed(example, '사용자').settings).toEqual({ requestsPerSecond: 500, shape: 'spike', location: 'korea' })
    expect(example.architecture.duration).toBe(300)
  })

  it('AC-40 api 는 replicas 2·파드 확장 켬, worker 는 replicas 6·파드 확장 끔이고 나머지는 EKS 기본값이다', () => {
    const { settings } = PRODUCTS.eks
    expect(elementNamed(example, 'api').settings).toEqual({ ...settings, count: 2, autoscale: { ...settings.autoscale, enabled: true } })
    expect(elementNamed(example, 'worker').settings).toEqual({ ...settings, count: 6 })
  })
})

describe('SPEC-012 노드의 크기 — 예시 일곱째의 구성', () => {
  const example = exampleById('memoryWorker')

  it('AC-28 "메모리가 먼저 차는 워커" 는 사용자 → 접수(Lambda) → 큐(SQS) → 워커(EKS) 다', () => {
    expect(linksOf(example.architecture)).toEqual(['사용자(user) → 접수(lambda)', '접수(lambda) → 큐(sqs)', '큐(sqs) → 워커(eks)'])
  })

  it('AC-28 사용자의 모양은 "갑자기", 꼭대기는 초당 1,000, 시험 길이는 5분이다', () => {
    expect(elementNamed(example, '사용자').settings).toEqual({ requestsPerSecond: 1000, shape: 'spike', location: 'korea' })
    expect(example.architecture.duration).toBe(300)
  })

  it('AC-28 워커는 요청량 250m · 3,072Mi, 큐에 쌓인 것 기준·파드 4~10 이고 나머지는 그 방식과 EKS 의 기본값이다', () => {
    const { settings } = PRODUCTS.eks
    expect(elementNamed(example, '워커').settings).toEqual({
      ...settings,
      count: 4,
      requests: { cpu: 250, memory: 3072 },
      autoscale: { ...settings.autoscale, enabled: true, method: 'queue', min: 4, max: 10, perPod: 5, wakeInterval: 30, interval: 15, scaleDownWait: 300 },
    })
  })
})

describe('SPEC-019 리전에 나누기 — 예시 여덟째의 구성', () => {
  const { architecture } = exampleById('twoRegions')

  it('AC-14 "두 리전에 나눈 서비스" 는 사용자 둘 → Route 53 → 서울과 버지니아의 ALB → API 서버(EKS) → DB(RDS 작게) 다', () => {
    expect(linksOf(architecture)).toEqual([
      '한국 사용자(user) → Route 53(route53)',
      '미국 사용자(user) → Route 53(route53)',
      'Route 53(route53) → ALB(alb)',
      'Route 53(route53) → ALB(alb)',
      'ALB(alb) → API 서버(eks)',
      'API 서버(eks) → DB(rdsSmall)',
      'ALB(alb) → API 서버(eks)',
      'API 서버(eks) → DB(rdsSmall)',
    ])
    expect(architecture.regions.map(({ code }) => code)).toEqual(['ap-northeast-2', 'us-east-1'])
  })

  it('AC-14 한국 사용자는 초당 300, 미국 동부 사용자는 초당 200 이고 모양은 "일정", 정책은 지연 기반이다', () => {
    const settingsOf = (kind: SimElement['kind']) => architecture.elements.filter((element) => element.kind === kind).map(({ settings }) => settings)
    expect(settingsOf('source')).toEqual([
      { requestsPerSecond: 300, shape: 'flat', location: 'korea' },
      { requestsPerSecond: 200, shape: 'flat', location: 'usEast' },
    ])
    expect(settingsOf('dns')).toEqual([{ ...PRODUCTS.route53.settings, policy: 'latency' }])
  })

  it('AC-14 두 리전의 구성은 같다: 이름 · 제품 · 설정이 같고 모두 제품의 기본값이다', () => {
    const [seoul, virginia] = architecture.regions.map(({ id }) => architecture.elements.filter((element) => isInRegion(element) && element.region === id))
    expect(seoul).toHaveLength(3)
    expect(virginia.map(withoutPlace)).toEqual(seoul.map(withoutPlace))
    for (const { product, settings } of seoul) expect(settings, product).toEqual(PRODUCTS[product].settings)
    expect(architecture.regions[1].cluster).toEqual(architecture.regions[0].cluster)
  })
})

describe('SPEC-020 리전 장애 — 예시 아홉째의 구성', () => {
  const [{ architecture: base }, { architecture }] = [exampleById('twoRegions'), exampleById('regionOutage')]
  const [seoul, virginia] = architecture.regions

  it('AC-17 "리전 하나가 죽는 서비스" 는 여덟째에서 서울의 장애와 버지니아의 API 서버 · DB · 노드 최소만 바꾼 것이다', () => {
    const changed = architecture.elements.filter((element, index) => JSON.stringify(element) !== JSON.stringify(base.elements[index]))
    expect(changed.map(({ id }) => id)).toEqual(['virginia-api', 'virginia-db'])
    expect(changed.map(({ x, y }) => [x, y])).toEqual(['virginia-api', 'virginia-db'].map((id) => base.elements.find((element) => element.id === id)).map((element) => [element?.x, element?.y]))
    expect(architecture.connections).toEqual(base.connections)
    expect(architecture.duration).toBe(base.duration)
    expect(seoul).toEqual({ ...base.regions[0], outage: { start: 60, length: null } })
    expect(virginia).toEqual({ ...base.regions[1], cluster: { nodes: { ...base.regions[1].cluster.nodes, min: 2 } } })
  })

  it('AC-17 버지니아의 API 서버는 파드 넷으로 시작하고 자동 확장이 켜져 있으며, DB 는 RDS 보통이다', () => {
    const { settings } = PRODUCTS.eks
    const inVirginia = architecture.elements.filter((element) => isInRegion(element) && element.region === virginia.id)
    expect(inVirginia.map(withoutPlace)).toEqual([
      { name: 'ALB', product: 'alb', kind: 'loadBalancer', settings: PRODUCTS.alb.settings },
      { name: 'API 서버', product: 'eks', kind: 'compute', settings: { ...settings, count: 4, autoscale: { ...settings.autoscale, enabled: true, min: 4 } } },
      { name: 'DB', product: 'rdsMedium', kind: 'db', settings: PRODUCTS.rdsMedium.settings },
    ])
  })
})

describe('SPEC-024 롤링 배포 — 예시 열째의 구성', () => {
  const example = exampleById('rollingUpdate')

  it('AC-21 "배포하는 동안의 서비스" 는 사용자 → ALB → API 서버(EKS) → DB(RDS 크게) 다', () => {
    expect(linksOf(example.architecture)).toEqual(['사용자(user) → ALB(alb)', 'ALB(alb) → API 서버(eks)', 'API 서버(eks) → DB(rdsLarge)'])
  })

  it('AC-21 사용자의 모양은 "일정", 초당 650, 시험 길이는 5분이다', () => {
    expect(elementNamed(example, '사용자').settings).toEqual({ requestsPerSecond: 650, shape: 'flat', location: 'korea' })
    expect(example.architecture.duration).toBe(300)
  })

  it('AC-21 API 서버는 파드 8 · 자동 확장 끔이고, 1:00 에 maxSurge 25% · maxUnavailable 25% 로 배포한다. 파드의 한살이는 EKS 기본값이다', () => {
    const { settings } = PRODUCTS.eks
    expect(elementNamed(example, 'API 서버').settings).toEqual({ ...settings, count: 8, rollout: { enabled: true, start: 60, maxSurge: 25, maxUnavailable: 25 } })
    expect(settings.autoscale).toMatchObject({ enabled: false, startupTime: 20, readyTime: 10, terminationTime: 5 })
  })
})
