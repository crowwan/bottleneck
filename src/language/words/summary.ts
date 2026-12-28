// 요약: 넓은 화면의 요약 조각과 좁은 화면의 위 줄
import { REGION_INFO } from '../../sim/regions'
import { wordsOf } from '../language'

const ko = {
  allHealthy: '모두 버팀',
  firstDown: '먼저 무너진 곳',
  none: '없음',
  outageIn: (regions: string) => `리전 장애 ${regions}`,
  responseTime: '응답 시간',
  errorRate: '오류율',
  regions: {
    'ap-northeast-2': REGION_INFO['ap-northeast-2'].name,
    'ap-northeast-1': REGION_INFO['ap-northeast-1'].name,
    'us-east-1': REGION_INFO['us-east-1'].name,
    'eu-central-1': REGION_INFO['eu-central-1'].name,
  },
}

const en = {
  allHealthy: 'All healthy',
  firstDown: 'Bottleneck',
  none: 'None',
  outageIn: (regions) => `Region outage: ${regions}`,
  responseTime: 'Response time',
  errorRate: 'Error rate',
  regions: {
    'ap-northeast-2': 'Seoul',
    'ap-northeast-1': 'Tokyo',
    'us-east-1': 'N. Virginia',
    'eu-central-1': 'Frankfurt',
  },
} satisfies typeof ko

export const summaryWords = wordsOf({ ko, en })
