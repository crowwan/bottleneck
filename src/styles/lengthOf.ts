// 길이 토큰(px)의 값을 계산된 스타일에서 읽는다. 읽지 못하면(CSS 가 없는 테스트 환경) 0.
// 놓는 자리를 JS 가 구하는 곳(캔버스의 놓기, 올리면 뜨는 정보, 잇는 중의 이유)이 같이 쓴다
export function lengthOf(style: CSSStyleDeclaration, name: string): number {
  return Number.parseFloat(style.getPropertyValue(name)) || 0
}
