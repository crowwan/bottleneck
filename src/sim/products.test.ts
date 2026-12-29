// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createElement, DEFAULT_CLUSTER, isDeployment, isProductId, PRODUCTS, type NetworkPlace, type Product, type ProductId } from './products'
import { emptyRoomOf, fitOf } from './room'
import { FIRST_REGION_ID } from './architecture'

const PLACE = { id: 'e1', name: '요소', x: 10, y: 20 }

// 스펙 "제품 (v0.1)" 표와 SPEC-006 "노드 설정", SPEC-008 "파드 확장"·"노드 확장" 표 그대로. 시간은 초, 비율은 0~1
const SPEC_TABLE: Record<ProductId, { kind: string; settings: object }> = {
  user: { kind: 'source', settings: { requestsPerSecond: 500, shape: 'flat', location: 'korea' } },
  alb: { kind: 'loadBalancer', settings: { limit: 5000 } },
  eks: {
    kind: 'compute',
    settings: {
      count: 8,
      concurrency: 8,
      workTime: 0.06,
      requests: { cpu: 450, memory: 1024 },
      autoscale: {
        enabled: false,
        method: 'utilization',
        min: 2,
        max: 30,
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
      rollout: { enabled: false, start: 60, maxSurge: 25, maxUnavailable: 25 },
    },
  },
  lambda: { kind: 'compute', settings: { count: 1000, concurrency: 1, workTime: 0.2, requests: { cpu: 450, memory: 1024 }, autoscale: null, rollout: null } },
  sqs: { kind: 'queue', settings: { maxWait: 60 } },
  elasticache: { kind: 'cache', settings: { limit: 20000, workTime: 0.002, hitRate: 0.7 } },
  rdsSmall: { kind: 'db', settings: { concurrency: 8, workTime: 0.02 } },
  rdsMedium: { kind: 'db', settings: { concurrency: 16, workTime: 0.02 } },
  rdsLarge: { kind: 'db', settings: { concurrency: 32, workTime: 0.02 } },
  externalAi: { kind: 'externalApi', settings: { limitPerMinute: 1800, workTime: 2 } },
  route53: { kind: 'dns', settings: { policy: 'latency', healthCheck: { enabled: true, interval: 30, threshold: 3 } } },
}

describe('SPEC-001 흐름 계산 — 제품', () => {
  it.each(Object.entries(SPEC_TABLE))('AC-6 제품 %s 를 골라 요소를 만들면 그 제품의 기본 설정값을 갖고, 틀 안에 드는 것은 첫 리전에 든다(SPEC-018)', (productId, expected) => {
    if (!isProductId(productId)) throw new Error(`제품 표에 ${productId} 가 없다`)
    expect(createElement(productId, PLACE)).toEqual({ ...PLACE, product: productId, ...expected, ...(PRODUCTS[productId].network === 'internet' ? {} : { region: FIRST_REGION_ID }) })
  })

  it('SPEC-010 클러스터의 기본값은 SPEC-006·008 의 노드 설정 표 그대로이고, 클러스터에 속하는 것은 EKS 컴퓨트뿐이다', () => {
    expect(DEFAULT_CLUSTER).toEqual({ nodes: { method: 'karpenter', instanceType: 'm7g.large', min: 1, max: 10, callInterval: 1, startupTime: 60, emptyWait: 0 } })
    const products = Object.keys(PRODUCTS).filter(isProductId)
    expect(products.filter((product) => isDeployment(createElement(product, PLACE)))).toEqual(['eks'])
  })

  it('SPEC-012 AC-2 Deployment 의 요청량 기본값은 450m · 1,024Mi 이고 기본 인스턴스 하나에 넷이 놓인다', () => {
    expect(PRODUCTS.eks.settings.requests).toEqual({ cpu: 450, memory: 1024 })
    expect(fitOf(emptyRoomOf(DEFAULT_CLUSTER.nodes.instanceType), PRODUCTS.eks.settings.requests).count).toBe(4)
  })

  it('제품 표에는 스펙 표의 제품만 있다', () => {
    expect(Object.keys(PRODUCTS).sort()).toEqual(Object.keys(SPEC_TABLE).sort())
  })

  it('제품 표의 값마다 출처(공개 문서 주소 또는 "임의")가 적혀 있다', () => {
    for (const product of Object.values(PRODUCTS)) {
      expect(Object.keys(product.sources).sort()).toEqual(Object.keys(product.settings).sort())
      for (const source of Object.values(product.sources)) {
        expect(source === '임의' || source.startsWith('https://')).toBe(true)
      }
    }
  })
})

describe('SPEC-016 구성도 틀 — 제품의 자리', () => {
  // 스펙 "틀과 그 안에 드는 것" 표 그대로
  const PLACES: Record<ProductId, NetworkPlace> = {
    user: 'internet',
    externalAi: 'internet',
    route53: 'internet',
    sqs: 'regional',
    alb: 'public',
    eks: 'private',
    lambda: 'private',
    rdsSmall: 'data',
    rdsMedium: 'data',
    rdsLarge: 'data',
    elasticache: 'data',
  }

  it('AC-1 제품마다 드는 자리가 스펙의 표와 같다', () => {
    expect(Object.fromEntries(Object.entries(PRODUCTS).map(([id, { network }]) => [id, network]))).toEqual(PLACES)
  })

  it('AC-1 자리가 빠진 제품은 타입 검사가 잡는다', () => {
    const { kind, name, settings, sources } = PRODUCTS.alb
    // @ts-expect-error 자리(network)가 없는 제품. 타입이 잡지 않게 되면 이 줄이 typecheck 에서 실패한다
    const withoutPlace: Product = { kind, name, settings, sources }
    expect(withoutPlace).not.toHaveProperty('network')
  })
})
