// 계산의 숫자 → 화면의 짧은 글자 (SPEC-002 "요소 블록에 보이는 값"의 표기, 시안 2판 라의 nf·pct·sec 를 따른다)
// 블록 안 폭(116px − 좌우 여백 = 96px)에 큰 숫자와 보조 숫자가 한 줄로 들어가야 해서 짧게 줄인다.
// 가장 긴 짝을 브라우저에서 재어 정했다(#25): "999%"·"쌓임 9,999"(35 + 53px), "쌓임 9,999"·"9.9분"(59 + 26px).
// 숫자는 같은 폭 숫자(tabular-nums)로 그려 자리 수가 바뀌어도 블록이 흔들리지 않는다(CSS)

const TEN_THOUSAND = 10_000
const HUNDRED_MILLION = 100_000_000

// 개수와 양: 1만 아래는 반올림한 정수에 천 단위 쉼표(1,333). 1만부터는 만·억으로 줄인다(1.2만, 12만, 1.2억)
export function formatCount(value: number): string {
  const rounded = Math.round(withoutNoise(value))
  if (rounded < TEN_THOUSAND) return rounded.toLocaleString('ko-KR')
  if (rounded < HUNDRED_MILLION) return shorten(rounded / TEN_THOUSAND, '만')
  return shorten(rounded / HUNDRED_MILLION, '억')
}

// 사용률(0~1, 넘으면 1 위) → 백분율. 100% 를 넘어도 자르지 않는다(113%).
// 1,000% 부터는 배로 줄인다(12배). "1,000%" 는 "쌓임 9,999" 와 함께 블록 폭을 넘는다
export function formatPercent(utilization: number): string {
  const percent = Math.round(withoutNoise(utilization * 100))
  if (percent < 1000) return `${percent}%`
  return `${formatCount(utilization)}배`
}

// 시간(초): 1초 아래는 ms(68ms), 10초 아래는 소수 한 자리(3.0초), 1분 아래는 정수(47초), 그 위는 분·시간을 같은 규칙으로
export function formatDuration(seconds: number): string {
  const milliseconds = Math.round(withoutNoise(seconds * 1000))
  if (milliseconds < 1000) return `${milliseconds}ms`
  if (Math.round(seconds) < 60) return withUnit(seconds, '초')
  const minutes = seconds / 60
  if (Math.round(minutes) < 60) return withUnit(minutes, '분')
  return withUnit(minutes / 60, '시간')
}

// 큐의 대기 시간: ms 를 쓰지 않고 소수 한 자리 초부터(0.4초). 큐 블록은 "쌓임 N" 옆이라 "999ms" 가 들어갈 자리가 없다
export function formatWait(seconds: number): string {
  if (Math.round(seconds) < 60) return withUnit(seconds, '초')
  return formatDuration(seconds)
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
  if (tenths === 0) return '0.1% 미만'
  if (tenths < 100) return `${(tenths / 10).toFixed(1)}%`
  return `${Math.round(tenths / 10)}%`
}

// 계산의 부동소수 오차(1,500 ÷ 1,333.3… = 1.1249999…)가 반올림을 한 칸 내리지 않게, 유효 숫자 12자리에서 끊는다
export function withoutNoise(value: number): number {
  return Number(value.toPrecision(12))
}

// 10 아래는 소수 한 자리, 그 위는 정수
function withUnit(value: number, unit: string): string {
  return Math.round(value * 10) < 100 ? `${value.toFixed(1)}${unit}` : `${formatCount(value)}${unit}`
}

// 만·억 단위: 10 아래는 소수 한 자리(".0" 은 뺀다), 그 위는 쉼표 정수
function shorten(value: number, unit: string): string {
  const tenths = Math.round(value * 10)
  if (tenths < 100) return `${tenths % 10 === 0 ? tenths / 10 : (tenths / 10).toFixed(1)}${unit}`
  return `${Math.round(value).toLocaleString('ko-KR')}${unit}`
}
