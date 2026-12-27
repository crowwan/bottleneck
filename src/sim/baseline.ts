// 기준 예시 (SPEC-001 "기준 예시"). 수용 기준의 숫자를 이 아키텍처로 잰다
// SPEC-002 의 첫 화면이 이 자리(x, y)대로 그린다. "정리"(SPEC-016, src/edit/tidy.ts)가 놓는 자리 그대로다:
// 왼쪽부터 사용자 | 퍼블릭 | 프라이빗 | 데이터 | 외부 API, 큐는 VPC 아래에서 API 서버보다 왼쪽이라 내려가는 선이 작업 처리를 비켜 지나간다
//
// 사용자 ─▶ ALB ─▶ API 서버(EKS) ─▶ 캐시(ElastiCache) ─▶ DB(RDS 작게)
//          넣기 2% ┊
//               ┊     작업 처리(Lambda) ─────────────▶ 외부 AI API
//               ▼     ▲
//            큐(SQS) ┄┘
import { createConnection, DEFAULT_DURATION, FIRST_REGION_ID, type Architecture } from './architecture'
import { createElement, PRODUCTS, seoulOnly } from './products'

export const BASELINE_ARCHITECTURE: Architecture = {
  duration: DEFAULT_DURATION,
  regions: seoulOnly(),
  elements: [
    createElement('user', { id: 'user', name: '사용자', x: 0, y: 0 }),
    createElement('alb', { id: 'alb', name: 'ALB', x: 220, y: 0 }),
    // 제품 기본값에서 파드만 16
    {
      id: 'api',
      name: 'API 서버',
      x: 480,
      y: 0,
      product: 'eks',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.eks.settings, count: 16 },
    },
    createElement('elasticache', { id: 'cache', name: '캐시', x: 740, y: 0 }),
    createElement('rdsSmall', { id: 'db', name: 'DB', x: 940, y: 0 }),
    createElement('sqs', { id: 'queue', name: '큐', x: 240, y: 380 }),
    // 동시 실행 30, 자기 일 0 (외부 API 를 기다리는 2초가 일의 전부)
    {
      id: 'worker',
      name: '작업 처리',
      x: 480,
      y: 180,
      product: 'lambda',
      region: FIRST_REGION_ID,
      kind: 'compute',
      settings: { ...PRODUCTS.lambda.settings, count: 30, workTime: 0 },
    },
    createElement('externalAi', { id: 'ai', name: '외부 AI API', x: 1160, y: 180 }),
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
