// 요소와 연결에 올리면 뜨는 정보, 길의 이름표, Route 53 의 나누기. 종류 · 상태 · 방식의 이름은 element.ts 에 있다
import { wordsOf } from '../language'

const NBSP = '\u00a0' // 줄이 바뀌어도 갈리지 않는 빈칸

const ko = {
  // 값 목록의 이름
  incoming: '들어오는 양',
  outgoing: '보내는 양',
  passing: '지나가는 양',
  dequeued: '꺼내 가는 양',
  capacity: '처리 한도',
  limit: '한도',
  usage: '사용률',
  rejected: '거절',
  timeouts: '타임아웃',
  piled: '쌓임',
  responseTime: '응답 시간',
  errorRate: '오류율',
  waitTime: '대기 시간',
  maxWait: '기다려도 되는 시간',
  hitRate: '적중률',
  location: '위치',
  pods: '파드',
  nodes: '노드',
  destinations: '가는 곳',
  cause: '원인',
  // 값
  none: '없음',
  allFail: '모두 실패',
  starting: '뜨는 중',
  requests: (count: string) => `${count}건`,
  perMinute: (amount: string) => `분당 ${amount}`,
  // 이름 아래 한 줄에 드는 설정
  podCount: (count: string) => `파드 ${count}`,
  podRange: (min: string, max: string) => `파드 ${min}~${max} 자동 확장`,
  concurrency: (count: string) => `동시 ${count}`,
  // 연결의 줄
  service: (total: string, running: string) => `Service — 파드 ${total}개 가운데 Running ${running}개가 받는다`,
  overflowing: (wanted: string, lost: string) => `${wanted} · ${lost} ${topicParticle(lost)} 못 받음`,
  goesDown: '리전 장애 — 가서 모두 실패한다',
  cutOff: '건강하지 않다고 판정해 보내지 않는다',
  betweenRegions: (latency: string) => `리전 사이 ${latency}`,
  measured: '공개 측정값이라 실제와 다를 수 있습니다.',
  measuredFromUser: '공개 측정값이라 실제와 다를 수 있습니다. 사용자와 리전 사이도 리전끼리의 값으로 봅니다.',
  // 넘치는 길의 이름표 두 줄
  combined: (rate: string) => `합쳐 ${rate}`,
  limitOf: (amount: string) => `한도 ${amount}`,
  // Route 53 이 나누는 리전
  checking: (failures: number, threshold: number) => `확인 중 ${failures}/${threshold}`,
  unhealthy: '건강하지 않음',
  samePlace: `같은${NBSP}곳`,
}

const en = {
  incoming: 'Incoming',
  outgoing: 'Outgoing',
  passing: 'Throughput',
  dequeued: 'Dequeued',
  capacity: 'Capacity',
  limit: 'Rate limit',
  usage: 'Utilization',
  rejected: 'Rejected',
  timeouts: 'Timeouts',
  piled: 'Backlog',
  responseTime: 'Response time',
  errorRate: 'Error rate',
  waitTime: 'Wait time',
  maxWait: 'Max wait time',
  hitRate: 'Hit rate',
  location: 'Location',
  pods: 'Pods',
  nodes: 'Nodes',
  destinations: 'Routed to',
  cause: 'Root cause',
  none: 'None',
  allFail: 'All requests fail',
  starting: 'Starting',
  requests: (count) => `${count}`, // 단위의 말은 줄의 이름을 따른다
  perMinute: (amount) => `${amount} req/min`,
  podCount: (count) => `Pods ${count}`,
  podRange: (min, max) => `Pods ${min}–${max}, autoscaling`,
  concurrency: (count) => `Concurrency ${count}`,
  service: (total, running) => `Service — routes to Running pods (${running} of ${total})`,
  overflowing: (wanted, lost) => `${wanted} · ${lost} dropped`,
  goesDown: 'Region outage — every request sent here fails',
  cutOff: 'Marked unhealthy — no requests are routed here',
  betweenRegions: (latency) => `Cross-region latency ${latency}`,
  measured: 'Based on public measurements. Actual latency may differ.',
  measuredFromUser: 'Based on public measurements. Actual latency may differ. Latency from users to a region uses region-to-region values.',
  combined: (rate) => `${rate} total`,
  limitOf: (amount) => `Capacity ${amount}`,
  checking: (failures, threshold) => `Checking ${failures}/${threshold}`,
  unhealthy: 'Unhealthy',
  samePlace: `same${NBSP}location`,
} satisfies typeof ko

export const tipWords = wordsOf({ ko, en })

// 숫자 뒤의 은 · 는: 이 · 사 · 오 · 구로 읽히는 끝자리만 받침이 없다
function topicParticle(amount: string): string {
  return /[2459]$/.test(amount) ? '는' : '은'
}
