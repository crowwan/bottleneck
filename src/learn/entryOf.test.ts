// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { KINDS, NODE_SCALE_METHODS, POD_SCALE_METHODS, type ConnectionMode } from '../sim/architecture'
import { isProductId, PRODUCTS } from '../sim/products'
import { ENTRY_BY_ID, type EntryId } from './entries'
import { ENTRY_OF_CLUSTER, ENTRY_OF_FRAME, ENTRY_OF_HEALTH_CHECK, ENTRY_OF_MODE, ENTRY_OF_NODE_METHOD, ENTRY_OF_OUTAGE, ENTRY_OF_POD_METHOD, ENTRY_OF_PRODUCT, ENTRY_OF_ROLLOUT, ENTRY_OF_ROUTING_POLICY, ENTRY_OF_ZONE } from './entryOf'

const nameOf = (id: EntryId) => ENTRY_BY_ID[id].name

// 제품 표의 차례대로 [종류, 제품 이름, 항목 이름]
const PRODUCT_ROWS = Object.keys(PRODUCTS)
  .filter(isProductId)
  .map((id) => [PRODUCTS[id].kind, PRODUCTS[id].name, nameOf(ENTRY_OF_PRODUCT[id])])

// docs/specs/SPEC-011-learn.md "설정 패널의 알아보기" 의 표를 옮겨 적었다
describe('SPEC-011 요소 알아보기 — 가리키기', () => {
  it('AC-5 제품마다 표의 항목을 가리킨다: EKS 컴퓨트는 Deployment, Lambda 컴퓨트는 Lambda', () => {
    expect(PRODUCT_ROWS).toEqual([
      ['source', '사용자', '사용자'],
      ['loadBalancer', 'ALB', '로드 밸런서 · ALB'],
      ['compute', 'EKS', 'Deployment'],
      ['compute', 'Lambda', 'Lambda'],
      ['queue', 'SQS', '큐 · SQS'],
      ['cache', 'ElastiCache', '캐시 · ElastiCache'],
      ['db', 'RDS 작게', 'DB · RDS'],
      ['db', 'RDS 보통', 'DB · RDS'],
      ['db', 'RDS 크게', 'DB · RDS'],
      ['externalApi', '외부 AI API', '외부 API'],
      ['dns', 'Route 53', 'Route 53'],
    ])
  })

  it('AC-5 종류마다 가리키는 항목이 있다(종류마다 제품이 하나 이상 있다)', () => {
    expect(new Set(PRODUCT_ROWS.map(([kind]) => kind))).toEqual(new Set(KINDS))
  })

  it('AC-5 연결은 호출과 "넣기와 꺼내기"이고, 넣기와 꺼내기는 같은 항목이다. 클러스터는 EKS 다', () => {
    const expected = { call: '호출', enqueue: '넣기와 꺼내기', dequeue: '넣기와 꺼내기' } satisfies Record<ConnectionMode, string>
    expect(Object.fromEntries(Object.entries(ENTRY_OF_MODE).map(([mode, id]) => [mode, nameOf(id)]))).toEqual(expected)
    expect(nameOf(ENTRY_OF_CLUSTER)).toBe('EKS')
  })

  it('SPEC-016 AC-7 구성도 틀의 이름표와 가용 영역이 가리키는 항목: 서브넷 셋은 같은 글이다', () => {
    expect(Object.entries(ENTRY_OF_FRAME).map(([frame, id]) => [frame, nameOf(id)])).toEqual([
      ['region', '리전'],
      ['vpc', 'VPC'],
      ['public', '서브넷'],
      ['private', '서브넷'],
      ['data', '서브넷'],
    ])
    expect(nameOf(ENTRY_OF_ZONE)).toBe('가용 영역')
  })

  it('SPEC-019 AC-15 라우팅 정책은 셋이 한 글이다', () => {
    expect(nameOf(ENTRY_OF_ROUTING_POLICY)).toBe('라우팅 정책')
  })

  it('SPEC-020 AC-18 묶음 "상태 확인"과 리전의 장애가 저마다의 글을 가리킨다', () => {
    expect([ENTRY_OF_HEALTH_CHECK, ENTRY_OF_OUTAGE].map(nameOf)).toEqual(['상태 확인', '넘어가기'])
  })

  it('SPEC-024 AC-22 묶음 "배포"가 롤링 배포를 가리킨다', () => {
    expect(nameOf(ENTRY_OF_ROLLOUT)).toBe('롤링 배포')
  })

  it('AC-5 확장 방식마다 그 방식의 항목을 가리킨다', () => {
    expect(POD_SCALE_METHODS.map((method) => [method, nameOf(ENTRY_OF_POD_METHOD[method])])).toEqual([['utilization', 'HPA'], ['queue', 'KEDA']])
    expect(NODE_SCALE_METHODS.map((method) => [method, nameOf(ENTRY_OF_NODE_METHOD[method])])).toEqual([
      ['karpenter', 'Karpenter'],
      ['clusterAutoscaler', 'Cluster Autoscaler'],
    ])
  })
})
