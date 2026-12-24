// ＋ 와 판(PlusMenu) 안에서 일어난 일인가. 블록의 키·포인터(ElementNode)와 블록 누르기(Canvas)는 그 안의 것을 받지 않는다.
// 판은 캔버스 밖(body)에 그리지만 React 의 이벤트는 블록까지 올라온다
export function inPlusMenu(event: { readonly target: EventTarget | null }): boolean {
  return event.target instanceof Element && event.target.closest('.plus-menu, .plus-picker') !== null
}
