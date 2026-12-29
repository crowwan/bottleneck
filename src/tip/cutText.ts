// 말줄임된 글자 찾기(SPEC-021 AC-16). 배치가 끝난 화면을 읽는다: 폭을 재서 무엇을 맞추지는 않는다(맞추는 것은 CSS 다)

// 글자를 담은 것: 단추면 단추 하나(이름 메뉴의 줄은 이름과 설명이 같이 뜬다), 아니면 말줄임하는 칸
export function holderOf(target: EventTarget | null): Element | null {
  if (!(target instanceof Element) || target.closest('.element-block, .frame-word, .event-line') !== null) return null // 블록의 정보와 틀의 뜻, Events 의 줄이 전체 글자를 같이 띄운다
  const button = target.closest('button')
  if (button !== null) return button
  for (let box: Element | null = target; box !== null; box = box.parentElement) if (shortens(box)) return box
  return null
}

// 그 안에서 말줄임된 글자들의 전체. 다 보이면 null
export function cutTextOf(holder: Element): string | null {
  const texts = [holder, ...holder.querySelectorAll('*')].filter((box) => shortens(box) && isCut(box)).map((box) => box.textContent?.trim() ?? '')
  return texts.length === 0 ? null : texts.join(' · ')
}

// 글자의 폭과 칸의 안쪽 폭을 소수까지 견준다: scrollWidth 는 정수라 1px 이 안 되게 넘쳐 말줄임된 것을 놓친다
function isCut(box: Element): boolean {
  const range = document.createRange()
  range.selectNodeContents(box)
  const { paddingLeft, paddingRight, borderLeftWidth, borderRightWidth } = getComputedStyle(box)
  const around = [paddingLeft, paddingRight, borderLeftWidth, borderRightWidth].reduce((sum, width) => sum + parseFloat(width), 0)
  return range.getBoundingClientRect().width > box.getBoundingClientRect().width - around + 0.01
}

function shortens(box: Element): boolean {
  const { textOverflow, overflowX } = getComputedStyle(box)
  return textOverflow === 'ellipsis' && overflowX !== 'visible'
}
