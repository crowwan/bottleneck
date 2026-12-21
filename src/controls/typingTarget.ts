// 키가 칸의 것인가 (SPEC-003 "지우기": 글자 칸·숫자 칸에 포커스가 있을 때는 키가 그 칸의 것이다).
// 글자를 치는 칸(input 의 글자 종류)과 고르는 칸(select)에 포커스가 있으면 앱의 단축키(Delete·Backspace)는 아무것도 하지 않는다.
// 슬라이더·켬/끔·단추는 칸이 아니다(그 위의 Delete 는 고른 것을 지운다)
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'number', 'email', 'url', 'tel', 'password'])

export function isTypingTarget(target: EventTarget | null): boolean {
  if (target instanceof HTMLSelectElement) return true
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
}
