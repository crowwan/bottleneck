// 고른 것 → 알아보기 항목의 id (SPEC-011 "설정 패널의 알아보기"의 표). React 를 모르는 순수한 값
// 제품·연결 방식·확장 방식이 늘면 여기에 빠진 것이 타입 오류가 된다
import type { ConnectionMode, NodeScaleMethod, PodScaleMethod } from '../sim/architecture'
import type { ProductId } from '../sim/products'
import type { EntryId } from './entries'

/** 요소의 항목. 제품이 종류를 정하므로(products.ts) 제품만 보면 된다: 컴퓨트는 EKS 와 Lambda 가 갈리고, RDS 셋은 같다. */
export const ENTRY_OF_PRODUCT: Readonly<Record<ProductId, EntryId>> = {
  user: 'user',
  alb: 'loadBalancer',
  eks: 'deployment',
  lambda: 'lambda',
  sqs: 'queue',
  elasticache: 'cache',
  rdsSmall: 'db',
  rdsMedium: 'db',
  rdsLarge: 'db',
  externalAi: 'externalApi',
  route53: 'route53',
}

/** 연결의 항목. 넣기와 꺼내기는 같은 글이다 */
export const ENTRY_OF_MODE: Readonly<Record<ConnectionMode, EntryId>> = {
  call: 'call',
  enqueue: 'enqueue',
  dequeue: 'enqueue',
}

/** Route 53 의 정책 칸의 항목. 정책 셋이 한 글에 있다(SPEC-019) */
export const ENTRY_OF_ROUTING_POLICY: EntryId = 'routingPolicy'

/** Route 53 의 묶음 "상태 확인"의 항목(SPEC-020) */
export const ENTRY_OF_HEALTH_CHECK: EntryId = 'healthCheck'

/** 리전의 카드의 장애 절의 항목(SPEC-020) */
export const ENTRY_OF_OUTAGE: EntryId = 'failover'

/** Deployment 의 묶음 "파드의 한살이"와 그 안의 "준비까지" 칸의 항목(SPEC-022) */
export const ENTRY_OF_POD_LIFECYCLE: EntryId = 'podLifecycle'
export const ENTRY_OF_READINESS: EntryId = 'readinessProbe'

/** Deployment 의 묶음 "배포"의 항목(SPEC-024) */
export const ENTRY_OF_ROLLOUT: EntryId = 'rollingUpdate'

/** 카드의 묶음 "Events"의 항목(SPEC-023) */
export const ENTRY_OF_EVENTS: EntryId = 'events'

/** 클러스터의 항목 */
export const ENTRY_OF_CLUSTER: EntryId = 'eks'

/** 노드의 항목. 클러스터 안에서만 고른다(SPEC-017) */
export const ENTRY_OF_NODE: EntryId = 'node'

/** 구성도 틀의 이름표(SPEC-016). 틀이 늘면 그리는 곳(DiagramFrames)이 빠진 것을 타입 오류로 안다 */
export const ENTRY_OF_FRAME = { region: 'region', vpc: 'vpc', public: 'subnet', private: 'subnet', data: 'subnet' } as const satisfies Readonly<Record<string, EntryId>>

/** 가용 영역의 글자(VPC 의 이름표 옆)와 클러스터 틀의 영역 띠 */
export const ENTRY_OF_ZONE: EntryId = 'availabilityZone'

/** 파드 확장 방식의 항목 */
export const ENTRY_OF_POD_METHOD: Readonly<Record<PodScaleMethod, EntryId>> = {
  utilization: 'hpa',
  queue: 'keda',
}

/** 노드 확장 방식의 항목 */
export const ENTRY_OF_NODE_METHOD: Readonly<Record<NodeScaleMethod, EntryId>> = {
  karpenter: 'karpenter',
  clusterAutoscaler: 'clusterAutoscaler',
}
