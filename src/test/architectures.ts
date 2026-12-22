// 테스트·측정용 아키텍처. 앱에는 들어가지 않는다
import { createConnection, DEFAULT_DURATION, type Architecture, type SimElement } from '../sim/architecture'
import { BASELINE_ARCHITECTURE } from '../sim/baseline'
import { createElement, DEFAULT_CLUSTER } from '../sim/products'

// 기준 예시에서 발생원의 초당 요청 수만 바꾼 것(계산·블록 값 테스트와 카탈로그가 쓴다. 화면 테스트는 슬라이더로 바꾼다)
export function baselineAt(requestsPerSecond: number): Architecture {
  return {
    ...BASELINE_ARCHITECTURE,
    elements: BASELINE_ARCHITECTURE.elements.map(
      (element): SimElement => (element.kind === 'source' ? { ...element, settings: { ...element.settings, requestsPerSecond } } : element),
    ),
  }
}

const COLUMN = 200
const ROW = 180

// 요소 30개짜리 아키텍처(갱신 속도·흐르는 점을 재는 데 쓴다, SPEC-002 AC-27).
// 사용자 → ALB → 갈래 넷. 갈래마다 API 서버 → 캐시 → DB, API 서버 → 결제 API, API 서버 ┄▶ 큐 ┄▶ 작업 처리 → 외부 AI API
export function thirtyElements(requestsPerSecond = 2000): Architecture {
  const branches = [0, 1, 2, 3]
  const middle = ((branches.length - 1) * ROW * 2) / 2
  const user = createElement('user', { id: 'user', name: '사용자', x: 0, y: middle })
  if (user.kind !== 'source') throw new Error('사용자는 발생원이다')
  const elements: SimElement[] = [
    { ...user, settings: { ...user.settings, requestsPerSecond } },
    createElement('alb', { id: 'alb', name: 'ALB', x: COLUMN, y: middle }),
  ]
  const connections = []
  for (const branch of branches) {
    const y = branch * ROW * 2
    const id = (name: string) => `${name}${branch + 1}`
    elements.push(
      createElement('eks', { id: id('api'), name: `API 서버 ${branch + 1}`, x: COLUMN * 2, y }),
      createElement('elasticache', { id: id('cache'), name: `캐시 ${branch + 1}`, x: COLUMN * 3, y }),
      createElement('rdsSmall', { id: id('db'), name: `DB ${branch + 1}`, x: COLUMN * 4, y }),
      createElement('externalAi', { id: id('pay'), name: `결제 API ${branch + 1}`, x: COLUMN * 5, y }),
      createElement('sqs', { id: id('queue'), name: `큐 ${branch + 1}`, x: COLUMN * 2, y: y + ROW }),
      createElement('lambda', { id: id('worker'), name: `작업 처리 ${branch + 1}`, x: COLUMN * 3, y: y + ROW }),
      createElement('externalAi', { id: id('ai'), name: `외부 AI API ${branch + 1}`, x: COLUMN * 4, y: y + ROW }),
    )
    connections.push(
      { ...createConnection(id('lb-'), 'alb', id('api')), share: 1 / branches.length },
      createConnection(id('c-cache-'), id('api'), id('cache')),
      createConnection(id('c-db-'), id('cache'), id('db')),
      { ...createConnection(id('c-pay-'), id('api'), id('pay')), share: 0.01 },
      { ...createConnection(id('c-queue-'), id('api'), id('queue')), share: 0.02 },
      createConnection(id('c-worker-'), id('queue'), id('worker')),
      { ...createConnection(id('c-ai-'), id('worker'), id('ai')), timeout: 30 },
    )
  }
  connections.unshift(createConnection('c-user', 'user', 'alb'))
  // 노드 최대는 갈래마다의 기본값 10 을 더한 것(판 4 까지의 파일을 열 때와 같다)
  const cluster = { nodes: { ...DEFAULT_CLUSTER.nodes, max: DEFAULT_CLUSTER.nodes.max * branches.length } }
  return { duration: DEFAULT_DURATION, cluster, elements, connections }
}
