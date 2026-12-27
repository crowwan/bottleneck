// 시간 토큰(ms, s)의 글자 → ms. 시간이 아니면 null. 빌드가 "300ms" 를 ".3s" 로 줄여 적기도 해 둘 다 읽는다
export function durationOf(text: string): number | null {
  const match = /^(\d*\.?\d+)(ms|s)$/.exec(text.trim())
  return match && Number(match[1]) * (match[2] === 's' ? 1000 : 1)
}
