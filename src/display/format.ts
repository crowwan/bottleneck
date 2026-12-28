// 계산의 숫자 → 화면의 짧은 글자 (SPEC-002 "요소 블록에 보이는 값"의 표기, 시안 2판 라의 nf·pct·sec 를 따른다)
// 블록 안 폭(116px − 좌우 여백 = 96px)에 숫자 둘이 들던 때(#25) 재어 줄인 표기다. 블록의 숫자는 하나가 되었지만(SPEC-016) 올리면 뜨는 정보·카드·요약이 같이 써서 그대로 둔다.
// 단위의 말은 언어마다 다르고(SPEC-021, src/language/words/units.ts) 줄이고 반올림하는 규칙은 같다.
// 숫자는 같은 폭 숫자(tabular-nums)로 그려 자리 수가 바뀌어도 블록이 흔들리지 않는다(CSS)
import { unitWords } from '../language/words/units'

// 개수와 양: 1만 아래는 반올림한 정수에 천 단위 쉼표(1,333). 1만부터는 만·억, 영어는 K·M·B 로 줄인다(1.2만, 12만, 1.2억 / 12K, 123K, 123M)
export function formatCount(value: number): string {
  const rounded = Math.round(withoutNoise(value))
  const large = unitWords().large.find(({ from }) => rounded >= from)
  return large === undefined ? rounded.toLocaleString('ko-KR') : shorten(rounded / large.divisor, large.unit)
}

// 1초에 지나는 요청: "초당 1,333" / "1,333 req/s". 덜 줄인 글자(tipFormat.ts 의 formatAmount)는 perSecond 로 감싼다
export function formatRate(value: number): string {
  return perSecond(formatCount(value))
}

export function perSecond(amount: string): string {
  return unitWords().perSecond(amount)
}

// 사용률(0~1, 넘으면 1 위) → 백분율. 100% 를 넘어도 자르지 않는다(113%).
// 1,000% 부터는 배로 줄인다(12배). "1,000%" 부터는 몇 배인지가 더 빨리 읽힌다
export function formatPercent(utilization: number): string {
  const percent = Math.round(withoutNoise(utilization * 100))
  if (percent < 1000) return `${percent}%`
  return formatTimes(utilization)
}

// 배: 사용률과 빠르기(4배 / 4×)
export function formatTimes(count: number): string {
  return unitWords().times(formatCount(count))
}

// 시간(초): 1초 아래는 ms(68ms), 10초 아래는 소수 한 자리(3.0초), 1분 아래는 정수(47초), 그 위는 분·시간을 같은 규칙으로
export function formatDuration(seconds: number): string {
  const units = unitWords()
  const milliseconds = Math.round(withoutNoise(seconds * 1000))
  if (milliseconds < 1000) return units.milliseconds(String(milliseconds))
  if (Math.round(seconds) < 60) return units.seconds(shortNumber(seconds))
  const minutes = seconds / 60
  if (Math.round(minutes) < 60) return units.minutes(shortNumber(minutes))
  return units.hours(shortNumber(minutes / 60))
}

// 큐의 대기 시간: ms 를 쓰지 않고 소수 한 자리 초부터(0.4초). 큐의 대기는 초 단위로 본다
export function formatWait(seconds: number): string {
  if (Math.round(seconds) < 60) return unitWords().seconds(shortNumber(seconds))
  return formatDuration(seconds)
}

// 길이(정수 초)를 분과 초로: 0초 · 45초 · 3분 · 1분 45초
export function formatLength(seconds: number): string {
  const units = unitWords()
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes === 0) return units.seconds(String(rest))
  return rest === 0 ? units.minutes(String(minutes)) : units.minutesAndSeconds(minutes, rest)
}

// 지난 시간(계산의 시각) → 분:초. 1초 아래는 버린다(시계처럼 올라간다)
export function formatElapsed(seconds: number): string {
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}

// 오류율(0~1) → 백분율. 10% 아래는 소수 한 자리(0.4%), 그 위는 정수(11%).
// 0 이 아닌데 0.1% 아래로 반올림되면 "0.1% 미만" — 오류가 있는데 0% 로 보이지 않게
export function formatErrorRate(rate: number): string {
  if (rate === 0) return '0%'
  const tenths = Math.round(withoutNoise(rate * 1000))
  if (tenths === 0) return formatLessThan('0.1%')
  if (tenths < 100) return `${(tenths / 10).toFixed(1)}%`
  return `${Math.round(tenths / 10)}%`
}

// 0 이 아닌데 0 으로 반올림되는 값: "0.1% 미만" / "<0.1%"
export function formatLessThan(value: string): string {
  return unitWords().lessThan(value)
}

// 계산의 부동소수 오차(1,500 ÷ 1,333.3… = 1.1249999…)가 반올림을 한 칸 내리지 않게, 유효 숫자 12자리에서 끊는다
export function withoutNoise(value: number): number {
  return Number(value.toPrecision(12))
}

// 10 아래는 소수 한 자리, 그 위는 정수
function shortNumber(value: number): string {
  return Math.round(value * 10) < 100 ? value.toFixed(1) : formatCount(value)
}

// 큰 수의 단위: 10 아래는 소수 한 자리(".0" 은 뺀다), 그 위는 쉼표 정수
function shorten(value: number, unit: string): string {
  const tenths = Math.round(value * 10)
  if (tenths < 100) return `${tenths % 10 === 0 ? tenths / 10 : (tenths / 10).toFixed(1)}${unit}`
  return `${Math.round(value).toLocaleString('ko-KR')}${unit}`
}
