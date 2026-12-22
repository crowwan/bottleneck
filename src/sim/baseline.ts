// 기준 예시 (SPEC-001 "기준 예시"). 수용 기준의 숫자를 이 아키텍처로 잰다
// SPEC-002 의 첫 화면이 이 자리(x, y)대로 그린다. 요소 블록(116×96)과 아래 이름표가 겹치지 않게 띄운다
//
// 사용자 ─▶ ALB ─▶ API 서버(EKS) ─▶ 캐시(ElastiCache) ─▶ DB(RDS 작게)
//                       ┊ 넣기 2%
//                       ▼
//                    큐(SQS) ┄▶ 작업 처리(Lambda) ─▶ 외부 AI API
import { createConnection, DEFAULT_DURATION, type Architecture } from './architecture'
import { createElement, DEFAULT_CLUSTER, PRODUCTS } from './products'

const COLUMN = 200 // 가로 간격
const ROW = 180 // 세로 간격

export const BASELINE_ARCHITECTURE: Architecture = {
  duration: DEFAULT_DURATION,
  cluster: DEFAULT_CLUSTER,
  elements: [
    createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 }),
    createElement('alb', { id: 'alb', name: 'ALB', x: COLUMN, y: 0 }),
    // 제품 기본값에서 파드만 16
    {
      id: 'api',
      name: 'API 서버',
      x: COLUMN * 2,
      y: 0,
      product: 'eks',
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 16 },
    },
    createElement('elasticache', { id: 'cache', name: '캐시', x: COLUMN * 3, y: 0 }),
    createElement('rdsSmall', { id: 'db', name: 'DB', x: COLUMN * 4, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: COLUMN * 2, y: ROW }),
    // 동시 실행 30, 자기 일 0 (외부 API 를 기다리는 2초가 일의 전부)
    {
      id: 'worker',
      name: '작업 처리',
      x: COLUMN * 3,
      y: ROW,
      product: 'lambda',
      kind: 'compute',
      settings: { ...PRODUCTS.lambda.settings, count: 30, workTime: 0 },
    },
    createElement('externalAi', { id: 'ai', name: '외부 AI API', x: COLUMN * 4, y: ROW }),
  ],
  connections: [
    createConnection('c1', 'user', 'alb'),
    createConnection('c2', 'alb', 'api'),
    // 캐시 → DB 비율 1: DB 로 가는 30% 는 적중률 70% 에서 나온다
    createConnection('c3', 'api', 'cache'),
    createConnection('c4', 'cache', 'db'),
    { ...createConnection('c5', 'api', 'queue'), share: 0.02 },
    createConnection('c6', 'queue', 'worker'),
    { ...createConnection('c7', 'worker', 'ai'), timeout: 30 },
  ],
}
