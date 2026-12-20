// 점을 움직이는 데 필요한 토큰 값. 값은 tokens.css 에만 있고(docs/design.md), 그리는 쪽은 여기서 읽는다.
// 크기·색은 CSS 가 토큰으로 바로 준다(ConnectionDots.css). 시간과 거리만 계산에 쓰여 읽는다
export const DOT_TOKENS = {
  travel: '--dot-travel', // 점이 연결 하나를 지나는 시간
  stop: '--dot-stop', // 점이 선 끝(화살촉) 앞에서 멈추는 거리
} as const

export type DotTokens = { readonly travelMs: number; readonly stop: number }

export function readDotTokens(read: (name: string) => string): DotTokens {
  const travel = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(read(DOT_TOKENS.travel).trim())
  const travelMs = travel ? Number(travel[1]) * (travel[2] === 's' ? 1000 : 1) : 0
  if (!(travelMs > 0)) throw new Error(`${DOT_TOKENS.travel} 를 시간(ms, s)으로 읽지 못했다: "${read(DOT_TOKENS.travel)}"`)
  const stop = /^(\d+(?:\.\d+)?)px$/.exec(read(DOT_TOKENS.stop).trim())
  if (!stop) throw new Error(`${DOT_TOKENS.stop} 를 px 로 읽지 못했다: "${read(DOT_TOKENS.stop)}"`)
  return { travelMs, stop: Number(stop[1]) }
}
