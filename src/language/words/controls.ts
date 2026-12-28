// 조작 조각과 트래픽 판, 좁은 화면의 조작 줄, 부하 테스트의 고르는 값
import { wordsOf } from '../language'

const ko = {
  pause: '멈춤',
  resume: '이어 가기',
  continueAtFinal: '끝 값으로 이어 가기', // 시험이 끝나서 멈췄을 때
  restart: '처음부터',
  speed: '빠르기',
  elapsed: '지난 시간',
  duration: '시험 길이',
  shapeAndDuration: '모양 · 길이',
  shapes: { flat: '일정', ramp: '서서히', spike: '갑자기', step: '계단', burst: '몰아서' },
  shapeOf: (name: string) => `${name} 모양`,
  trafficOf: (name: string) => `${name} 트래픽`,
  requestsPerSecondOf: (name: string) => `${name} 초당 요청 수`,
  rate: { unit: '초당', isAfter: false }, // 숫자 칸의 단위와, 그것이 칸의 뒤에 오는가
  finished: (duration: string) => `${duration} 부하 테스트가 끝났습니다`,
}

const en = {
  pause: 'Pause',
  resume: 'Resume',
  continueAtFinal: 'Continue at final rate',
  restart: 'Restart',
  speed: 'Speed',
  elapsed: 'Elapsed time',
  duration: 'Duration',
  shapeAndDuration: 'Load profile · Duration',
  shapes: { flat: 'Constant', ramp: 'Ramp-up', spike: 'Spike', step: 'Step', burst: 'Burst' },
  shapeOf: (name) => `${name} load profile`,
  trafficOf: (name) => `${name} traffic`,
  requestsPerSecondOf: (name) => `${name} requests per second`,
  rate: { unit: 'req/s', isAfter: true },
  finished: (duration) => `The ${duration} load test has finished`,
} satisfies typeof ko

export const controlsWords = wordsOf({ ko, en })
