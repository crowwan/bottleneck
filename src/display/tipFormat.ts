// 올리면 뜨는 정보의 숫자 표기 (SPEC-002 "올리면 뜨는 정보"). 블록(format.ts)과 달리 폭(--tip-w)에 여유가 있어 줄이지 않는다:
// 1만이 넘어도 만·억으로 줄이지 않고, 사용률은 1,000% 를 넘어도 배로 바꾸지 않고, 100 아래의 양은 소수 한 자리까지 적는다.
// 시간은 블록과 같은 표기(format.ts 의 formatDuration·formatWait)를 쓴다

// 양: 100 아래는 소수 한 자리(".0" 은 뺀다, 26.7·15), 그 위는 반올림한 정수에 천 단위 쉼표(1,333·20,000)
export function formatAmount(value: number): string {
  const clean = withoutNoise(value)
  if (Math.round(clean * 10) < 1000) return (Math.round(clean * 10) / 10).toLocaleString('ko-KR')
  return Math.round(clean).toLocaleString('ko-KR')
}

// 건수(쌓인 것, 개수): 반올림한 정수에 쉼표. 블록의 "쌓임 N" 과 같은 반올림
export function formatWhole(value: number): string {
  return Math.round(withoutNoise(value)).toLocaleString('ko-KR')
}

// 사용률(0~1, 넘으면 1 위) → 반올림한 백분율에 쉼표(113%, 1,200%)
export function formatUsage(utilization: number): string {
  return `${Math.round(withoutNoise(utilization * 100)).toLocaleString('ko-KR')}%`
}

// 오류율(0~1): 0 보다 크고 10% 아래면 소수 한 자리(0.5%), 그 밖은 정수(0%, 11%). 작은 오류가 0% 로 숨지 않게
export function formatErrorRate(rate: number): string {
  const percent = withoutNoise(rate * 100)
  if (percent > 0 && Math.round(percent * 10) < 100) return `${percent.toFixed(1)}%`
  return `${Math.round(percent)}%`
}

// 계산의 부동소수 오차(150.00000000000003, 1.1249999…)가 반올림을 흔들지 않게 유효 숫자 12자리에서 끊는다(format.ts 와 같은 방법)
function withoutNoise(value: number): number {
  return Number(value.toPrecision(12))
}
