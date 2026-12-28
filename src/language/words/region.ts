// 리전과 사용자의 위치의 이름, 리전의 이름표 · 카드 · 복제 · 장애
import { REGION_INFO } from '../../sim/regions'
import { wordsOf } from '../language'

const ko = {
  names: {
    'ap-northeast-2': REGION_INFO['ap-northeast-2'].name,
    'ap-northeast-1': REGION_INFO['ap-northeast-1'].name,
    'us-east-1': REGION_INFO['us-east-1'].name,
    'eu-central-1': REGION_INFO['eu-central-1'].name,
  },
  locations: { korea: '한국', japan: '일본', usEast: '미국 동부', centralEurope: '유럽 중부' },
  region: '리전',
  copy: '리전 복제',
  copyNamed: (name: string) => `${name} 리전 복제`,
  // endsClosed: 이름이 받침으로 끝나는가. 조사가 갈린다(한국어만)
  copyTitle: (name: string, endsClosed: boolean) => `${name}${endsClosed ? '을' : '를'} 복제`,
  remove: '리전 지우기',
  limit: '리전은 셋까지 둡니다', // MAX_REGIONS. 수를 말로 적어, 끝이 바뀌면 같이 고친다(regionText.test.ts)
  elements: '요소',
  elementCount: (count: string) => `${count}개`,
  cost: '비용',
  outage: '장애',
  outageStart: '시작',
  outageToEnd: '끝까지',
  outageLength: '길이',
  restarts: '바꾸면 처음부터 다시 돕니다',
  failures: (count: string) => `이 장애로 실패한 요청 약 ${count}건`,
}

const en = {
  names: {
    'ap-northeast-2': 'Seoul',
    'ap-northeast-1': 'Tokyo',
    'us-east-1': 'N. Virginia',
    'eu-central-1': 'Frankfurt',
  },
  locations: { korea: 'Korea', japan: 'Japan', usEast: 'US East', centralEurope: 'Central Europe' },
  region: 'Region',
  copy: 'Duplicate region',
  copyNamed: (name) => `Duplicate region ${name}`,
  copyTitle: (name) => `Duplicate ${name}`,
  remove: 'Delete region',
  limit: 'Up to three regions',
  elements: 'Elements',
  elementCount: (count) => `${count}`,
  cost: 'Cost',
  outage: 'Outage',
  outageStart: 'Start',
  outageToEnd: 'Until the end',
  outageLength: 'Duration',
  restarts: 'Changes restart the test',
  failures: (count) => `About ${count} requests failed in this outage`,
} satisfies typeof ko

export const regionWords = wordsOf({ ko, en })
