// ＋ 와 판(PlusMenu) 안에서 일어난 일인가. 블록의 키·포인터(ElementNode)와 블록 누르기(Canvas)는 그 안의 것을 받지 않는다
export function inPlusMenu(event: { readonly target: EventTarget }): boolean {
  return event.target instanceof Element && event.target.closest('.plus-menu') !== null
}
