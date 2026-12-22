// 키가 칸의 것인가 (SPEC-003 "지우기": 글자 칸·숫자 칸에 포커스가 있을 때는 키가 그 칸의 것이다).
// 글자를 치는 칸(input 의 글자 종류)과 고르는 칸(select)에 포커스가 있으면 앱의 단축키(Delete·Backspace)는 아무것도 하지 않는다.
// 슬라이더·켬/끔·단추는 칸이 아니다(그 위의 Delete 는 고른 것을 지운다)
const TEXT_INPUT_TYPES = new Set(['text', 'search', 'number', 'email', 'url', 'tel', 'password'])

export function isTypingTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLSelectElement || isTextField(target)
}

// 글자를 치는 칸인가(SPEC-003 "되돌리기": 글자 칸·숫자 칸에서 치는 ⌘Z 는 칸의 것 — 브라우저의 글자 되돌리기).
// 고르는 칸에는 되돌릴 글자가 없어 ⌘Z 는 앱이 받는다(제품을 바꾸고 바로 ⌘Z)
export function isTextField(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && TEXT_INPUT_TYPES.has(target.type)
}

// 화살표가 포커스를 받은 것의 키인가(SPEC-009 "같이 옮기기"): Tab 으로 가는 것(칸·단추·블록)이면 그것의 것이다. 블록은 스스로 옮긴다(ElementNode).
// 캔버스(tabIndex -1)나 문서에 있으면 앱이 받는다
export function takesArrows(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.tabIndex >= 0
}

// Space 가 포커스를 받은 것의 키인가(SPEC-009 "보는 키"): 단추·링크·고르는 칸·라디오·켬/끔은 Space 로 눌리고, 글자 칸은 빈칸이 들어간다.
// 앱도 받으면 한 번 눌러 두 번 바뀐다. 슬라이더에는 Space 의 일이 없어 앱이 받는다
export function takesSpace(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement) return target.type !== 'range'
  return target instanceof Element && target.closest('button, a[href], select, summary') !== null
}
