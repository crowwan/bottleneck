// 숫자에 붙는 단위(SPEC-021 "숫자와 단위"). 줄이고 반올림하는 규칙은 두 언어가 같고 말만 다르다. 읽는 곳은 src/display/format.ts
import { wordsOf } from '../language'

const NBSP = '\u00a0' // 길이의 분과 초는 줄이 바뀌어도 갈리지 않는다

// 큰 수를 줄이는 단위 하나: from 부터 divisor 로 나눠 unit 을 붙인다
type LargeUnit = { readonly from: number; readonly divisor: number; readonly unit: string }

const KO_LARGE: readonly LargeUnit[] = [
  { from: 100_000_000, divisor: 100_000_000, unit: '억' },
  { from: 10_000, divisor: 10_000, unit: '만' },
]
// M 과 B 는 반올림하면 1,000K · 1,000M 이 될 값부터
const EN_LARGE: readonly LargeUnit[] = [
  { from: 999_500_000, divisor: 1_000_000_000, unit: 'B' },
  { from: 999_500, divisor: 1_000_000, unit: 'M' },
  { from: 10_000, divisor: 1_000, unit: 'K' },
]

const ko = {
  large: KO_LARGE, // from 이 큰 것부터
  perSecond: (amount: string) => `초당 ${amount}`,
  times: (count: string) => `${count}배`,
  milliseconds: (value: string) => `${value}ms`,
  seconds: (value: string) => `${value}초`,
  minutes: (value: string) => `${value}분`,
  hours: (value: string) => `${value}시간`,
  minutesAndSeconds: (minutes: number, seconds: number) => `${minutes}분${NBSP}${seconds}초`,
  lessThan: (value: string) => `${value} 미만`,
  perHour: (price: string) => `시간당 ${price}`,
  perHourMark: '/시간', // 값만 굵게 적는 비용 단추
  perMonth: (price: string) => `한 달 ${price}`,
}

const en = {
  large: EN_LARGE,
  perSecond: (amount) => `${amount} req/s`,
  times: (count) => `${count}×`,
  milliseconds: (value) => `${value} ms`,
  seconds: (value) => `${value} s`,
  minutes: (value) => `${value} min`,
  hours: (value) => `${value} h`,
  minutesAndSeconds: (minutes, seconds) => `${minutes}${NBSP}min${NBSP}${seconds}${NBSP}s`,
  lessThan: (value) => `<${value}`,
  perHour: (price) => `${price}/hr`,
  perHourMark: '/hr',
  perMonth: (price) => `${price}/mo`,
} satisfies typeof ko

export const unitWords = wordsOf({ ko, en })
