// 제품 표 (SPEC-001 "제품 (v0.1)"). 제품은 종류의 동작에 기본 설정값만 더한다
// 시간은 초, 비율은 0~1. 값마다 출처를 적는다: 공개 문서 주소, '임의', '어림'(문서의 숫자에서 어림한 값)
import {
  FIRST_REGION_ID,
  isInRegion,
  type Architecture,
  type ClusterSettings,
  type ComputeElement,
  type Kind,
  type KindSettings,
  type OutsideKind,
  type PodRequests,
  type Region,
  type SettingsByKind,
  type SimElement,
} from './architecture'
import { DEFAULT_HEALTH_CHECK } from './failover'
import { NODE_METHOD_DEFAULTS, POD_METHOD_DEFAULTS } from './methods'
import { DEFAULT_NAME_LANGUAGE, type NameLanguage } from './names'
import { DEFAULT_ROLLOUT } from './rollout'

export type Source = '임의' | '어림' | `https://${string}`

// 구성도에서 드는 자리(SPEC-016 "틀과 그 안에 드는 것"). 틀의 네모는 src/frames/diagramRects.ts
export type NetworkPlace =
  | 'internet' // 틀 밖
  | 'regional' // 리전 안 · VPC 밖
  | 'public' // 퍼블릭 서브넷
  | 'private' // 프라이빗 서브넷
  | 'data' // 데이터 서브넷

type ProductOf<K extends Kind> = {
  readonly kind: K
  readonly name: string
  readonly network: K extends OutsideKind ? 'internet' : Exclude<NetworkPlace, 'internet'>
  readonly settings: SettingsByKind[K]
  readonly sources: { readonly [Key in keyof SettingsByKind[K]]: Source }
}

export type Product = { [K in Kind]: ProductOf<K> }[Kind]

// maxSurge · maxUnavailable 의 기본값 25% (공개). 배포를 걸지 않은 채이고 시작 60초는 임의다
const DEPLOYMENT_STRATEGY = 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/'

const LAMBDA_QUOTAS = 'https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html'

// 기본 요청량. 기본 인스턴스(m7g.large) 하나에 넷이 놓이는 값(SPEC-012 "요청량")
export const DEFAULT_REQUESTS: PodRequests = { cpu: 450, memory: 1024 }

export const PRODUCTS = {
  user: {
    kind: 'source',
    name: '사용자',
    network: 'internet',
    settings: { requestsPerSecond: 500, shape: 'flat', location: 'korea' },
    sources: { requestsPerSecond: '임의', shape: '임의', location: '임의' },
  },
  // ALB 는 공개된 고정 한도가 없다
  alb: {
    kind: 'loadBalancer',
    name: 'ALB',
    network: 'public',
    settings: { limit: 5000 },
    sources: { limit: '임의' },
  },
  eks: {
    kind: 'compute',
    name: 'EKS',
    network: 'private',
    settings: {
      count: 8, // 파드 수
      concurrency: 8, // 파드당 동시 처리
      workTime: 0.06,
      requests: DEFAULT_REQUESTS,
      // 사용률 기준. 큐 기준에만 있는 값(perPod·wakeInterval)도 그 방식의 기본값으로 둔다. 방식이 정하는 값의 출처는 methods.ts
      autoscale: {
        ...POD_METHOD_DEFAULTS.queue.values,
        ...POD_METHOD_DEFAULTS.utilization.values,
        enabled: false,
        method: 'utilization',
        max: 30,
        // 받기 시작하기까지 20 + 10 = 30초. 근거는 docs/ideas/pod-lifecycle.md 1 · 2절
        startupTime: 20,
        readyTime: 10,
        terminationTime: 5,
      },
      rollout: DEFAULT_ROLLOUT,
    },
    sources: { count: '임의', concurrency: '임의', workTime: '임의', requests: '임의', autoscale: '임의', rollout: DEPLOYMENT_STRATEGY },
  },
  // 동시 실행 1,000 = 개수 1,000 × 동시 처리 1. 1,000 은 계정·리전의 공개 기본 한도
  lambda: {
    kind: 'compute',
    name: 'Lambda',
    network: 'private',
    settings: { count: 1000, concurrency: 1, workTime: 0.2, requests: DEFAULT_REQUESTS, autoscale: null, rollout: null },
    sources: { count: LAMBDA_QUOTAS, concurrency: '임의', workTime: '임의', requests: '임의', autoscale: '임의', rollout: '임의' },
  },
  // 표준 큐는 처리량 한도가 사실상 없다(공개):
  // https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html
  sqs: {
    kind: 'queue',
    name: 'SQS',
    network: 'regional',
    settings: { maxWait: 60 },
    sources: { maxWait: '임의' },
  },
  elasticache: {
    kind: 'cache',
    name: 'ElastiCache',
    network: 'data',
    settings: { limit: 20000, workTime: 0.002, hitRate: 0.7 },
    sources: { limit: '임의', workTime: '임의', hitRate: '임의' },
  },
  rdsSmall: {
    kind: 'db',
    name: 'RDS 작게',
    network: 'data',
    settings: { concurrency: 8, workTime: 0.02 },
    sources: { concurrency: '임의', workTime: '임의' },
  },
  rdsMedium: {
    kind: 'db',
    name: 'RDS 보통',
    network: 'data',
    settings: { concurrency: 16, workTime: 0.02 },
    sources: { concurrency: '임의', workTime: '임의' },
  },
  rdsLarge: {
    kind: 'db',
    name: 'RDS 크게',
    network: 'data',
    settings: { concurrency: 32, workTime: 0.02 },
    sources: { concurrency: '임의', workTime: '임의' },
  },
  // 공급자와 요금제마다 다르다
  externalAi: {
    kind: 'externalApi',
    name: '외부 AI API',
    network: 'internet',
    settings: { limitPerMinute: 1800, workTime: 2 },
    sources: { limitPerMinute: '임의', workTime: '임의' },
  },
  // 이름을 풀어 줄 뿐이라 한도도 자기 일 시간도 없다(SPEC-019)
  route53: {
    kind: 'dns',
    name: 'Route 53',
    network: 'internet',
    settings: { policy: 'latency', healthCheck: DEFAULT_HEALTH_CHECK },
    sources: { policy: '임의', healthCheck: 'https://aws.amazon.com/route53/faqs/' },
  },
} as const satisfies Record<string, Product>

export type ProductId = keyof typeof PRODUCTS

// 제품의 영어 이름(SPEC-021). 한국어 이름은 위 표의 name 이다. 제품을 더하면 타입이 빠진 것을 잡는다
const ENGLISH_NAMES: Readonly<Record<ProductId, string>> = {
  user: 'Users',
  alb: 'ALB',
  eks: 'EKS',
  lambda: 'Lambda',
  sqs: 'SQS',
  elasticache: 'ElastiCache',
  rdsSmall: 'RDS small',
  rdsMedium: 'RDS medium',
  rdsLarge: 'RDS large',
  externalAi: 'External AI API',
  route53: 'Route 53',
}

export function productNameOf(product: ProductId, language: NameLanguage = DEFAULT_NAME_LANGUAGE): string {
  return language === 'en' ? ENGLISH_NAMES[product] : PRODUCTS[product].name
}

export function isProductId(value: string): value is ProductId {
  return Object.hasOwn(PRODUCTS, value)
}

// 클러스터의 기본값. 방식이 정하는 값의 출처는 methods.ts, 나머지(인스턴스 종류·노드 최소·최대)는 임의
// 노드 최대 10 은 Deployment 하나의 파드 최대 30 이 다 들어가는 수(SPEC-006 "노드 설정")
export const DEFAULT_CLUSTER: ClusterSettings = {
  nodes: { ...NODE_METHOD_DEFAULTS.karpenter.values, method: 'karpenter', instanceType: 'm7g.large', min: 1, max: 10 },
}

// 처음의 리전: 서울 하나(SPEC-018)
export function seoulOnly(cluster: ClusterSettings = DEFAULT_CLUSTER): readonly Region[] {
  return [{ id: FIRST_REGION_ID, code: 'ap-northeast-2', cluster }]
}

// 클러스터에 속한 워크로드인가(SPEC-010): 제품이 EKS 인 컴퓨트
export function isDeployment(element: SimElement): element is ComputeElement {
  return element.kind === 'compute' && element.product === 'eks'
}

// 그 리전의 클러스터에 속한 Deployment 들, 요소 목록의 차례(SPEC-018)
export function deploymentsIn({ elements }: Architecture, regionId: string): ComputeElement[] {
  return elements.filter(isDeployment).filter(({ region }) => region === regionId)
}

// 요소의 자리와 이름. 나머지(종류, 설정값)는 제품에서 온다
export type ElementPlace = {
  readonly id: string
  readonly name: string
  readonly x: number
  readonly y: number
}

// 제품을 골라 요소를 만든다. 설정값은 그 제품의 기본값이다. region(리전의 id)은 틀 밖의 제품이면 쓰지 않는다
export function createElement(productId: ProductId, place: ElementPlace, region: string = FIRST_REGION_ID): SimElement {
  const settings: KindSettings = kindSettingsOf(PRODUCTS[productId])
  return isInRegion(settings) ? { ...place, product: productId, ...settings, region } : { ...place, product: productId, ...settings }
}

// 제품에서 종류와 설정값 짝만 꺼낸다. 같은 제품에서 꺼내므로 둘이 어긋나지 않는다
function kindSettingsOf<K extends Kind>(product: ProductOf<K>): KindSettings<K> {
  return { kind: product.kind, settings: product.settings }
}
