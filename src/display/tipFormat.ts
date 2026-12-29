// 올리면 뜨는 정보의 숫자 표기 (SPEC-002 "올리면 뜨는 정보"). 블록(format.ts)과 달리 폭(--tip-w)에 여유가 있어 줄이지 않는다:
// 1만이 넘어도 만·억(영어는 K·M)으로 줄이지 않고, 사용률은 1,000% 를 넘어도 배로 바꾸지 않고, 100 아래의 양은 소수 한 자리까지 적는다.
// 시간은 블록과 같은 표기(format.ts 의 formatDuration·formatWait), 오류율은 위 줄과 같은 표기(summary/summarize.ts)를 쓴다

// 초당 양은 format.ts 의 perSecond 로 감싼다("초당 26.7" / "26.7 req/s")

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

// 초마다 더한 어림의 건수(실패한 요청, SPEC-020 · 024): 만 건부터는 천 단위로, 그 아래는 더 잘게 반올림한다. 적을 만큼 없으면 null
export function roundedCount(count: number): string | null {
  const step = count >= 10_000 ? 1000 : count >= 1000 ? 100 : 10
  const rounded = Math.round(count / step) * step
  return rounded === 0 ? null : formatWhole(rounded)
}

// 사용률(0~1, 넘으면 1 위) → 반올림한 백분율에 쉼표(113%, 1,200%)
export function formatUsage(utilization: number): string {
  return `${Math.round(withoutNoise(utilization * 100)).toLocaleString('ko-KR')}%`
}

// 계산의 부동소수 오차(150.00000000000003, 1.1249999…)가 반올림을 흔들지 않게 유효 숫자 12자리에서 끊는다(format.ts 와 같은 방법)
function withoutNoise(value: number): number {
  return Number(value.toPrecision(12))
}
