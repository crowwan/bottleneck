// 요약: 넓은 화면의 요약 조각과 좁은 화면의 위 줄
import { wordsOf } from '../language'

const ko = {
  allHealthy: '모두 버팀',
  firstDown: '먼저 무너진 곳',
  none: '없음',
  outageIn: (regions: string) => `리전 장애 ${regions}`,
  responseTime: '응답 시간',
  errorRate: '오류율',
}

const en = {
  allHealthy: 'All healthy',
  firstDown: 'Bottleneck',
  none: 'None',
  outageIn: (regions) => `Region outage: ${regions}`,
  responseTime: 'Response time',
  errorRate: 'Error rate',
} satisfies typeof ko

export const summaryWords = wordsOf({ ko, en })
