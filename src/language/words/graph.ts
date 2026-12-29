// 그래프: 띠와 판, 선의 이름과 값, 못 따라간 동안, 리전 장애의 표시
import { wordsOf } from '../language'

const NBSP = '\u00a0' // 줄이 바뀌면 "앞 시험"의 앞에서만

const ko = {
  graph: '그래프',
  legend: '범례',
  // 선의 이름
  traffic: '트래픽',
  upcoming: '올 모양',
  piled: '쌓임',
  incoming: '들어오는 양',
  capacity: '처리 한도',
  previous: '앞 시험',
  // 이름과 값: "트래픽 초당 500"
  named: (name: string, value: string) => `${name} ${value}`,
  count: '개수',
  pods: '파드',
  nodeUp: (number: number) => `노드 ${number}`,
  response: (time: string) => `응답 ${time}`,
  errors: (rate: string) => `오류 ${rate}`,
  // 그림의 읽히는 이름
  overview: '시간에 따른 트래픽과 응답 시간',
  waitingOverTime: '시간에 따라 쌓인 것',
  incomingOverTime: '시간에 따른 들어오는 양',
  incomingAndCapacityOverTime: '시간에 따른 들어오는 양과 처리 한도',
  behind: (length: string) => `못 따라간 동안 ${length}`,
  neverBehind: '없음',
  previousBehind: (length: string) => `앞${NBSP}시험${NBSP}${length}`,
  // 리전 장애의 구간과 세로선
  outage: '장애',
  outageMarks: '장애의 시각',
  marks: { judged: '판정', moved: '다 넘어감', healthy: '다시 건강함', returned: '다 돌아옴' },
  checksFailed: (checks: number) => `상태 확인이 ${checks}번 실패`,
  checksPassed: (checks: number) => `상태 확인이 ${checks}번 성공`,
  dnsExpired: 'DNS 캐시가 모두 끝남',
  // Events 의 표식
  eventMarks: 'Events 의 시각',
  moreReasons: (count: number) => `외 ${count}`,
}

const en = {
  graph: 'Graph',
  legend: 'Legend',
  traffic: 'Traffic',
  upcoming: 'Upcoming load',
  piled: 'Backlog',
  incoming: 'Incoming',
  capacity: 'Capacity',
  previous: 'Previous run',
  named: (name, value) => `${name} ${value}`,
  count: 'Count',
  pods: 'Pods',
  nodeUp: (number) => `Node ${number}`,
  response: (time) => `Response ${time}`,
  errors: (rate) => `Errors ${rate}`,
  overview: 'Traffic and response time over time',
  waitingOverTime: 'Backlog over time',
  incomingOverTime: 'Incoming requests over time',
  incomingAndCapacityOverTime: 'Incoming requests and capacity over time',
  behind: (length) => `Scaling lag ${length}`,
  neverBehind: 'None',
  previousBehind: (length) => `Previous${NBSP}run${NBSP}${length}`,
  outage: 'Outage',
  outageMarks: 'Outage timeline',
  marks: { judged: 'Marked unhealthy', moved: 'Failover complete', healthy: 'Marked healthy', returned: 'Failback complete' },
  checksFailed: (checks) => `${checks} failed health ${checks === 1 ? 'check' : 'checks'}`,
  checksPassed: (checks) => `${checks} successful health ${checks === 1 ? 'check' : 'checks'}`,
  dnsExpired: 'all DNS caches expired',
  eventMarks: 'Events timeline',
  moreReasons: (count) => `+${count} more`,
} satisfies typeof ko

export const graphWords = wordsOf({ ko, en })
