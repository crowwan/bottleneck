// 영어 화면에 남은 한글을 모으는 도우미(SPEC-021 AC-5 · AC-9): 글자 · 고르는 줄 · 칸의 값 · 읽히는 이름 · 올리면 뜨는 title.
// 컴포넌트 테스트와 E2E(locator.evaluate)가 같이 쓴다. 브라우저로 넘어가는 함수라 밖의 것을 쓰지 않는다.
// names: 사람이 적은 이름처럼 옮기지 않는 것. 한국어로 만든 문서를 볼 때만 넘긴다
export function koreanLeft(root: Element | null, names: readonly string[] = []): string[] {
  if (root === null) throw new Error('볼 것이 그려지지 않았다')
  const hangul = /[\u3130-\u318f\uac00-\ud7a3]/
  const longFirst = [...names].sort((a, b) => b.length - a.length) // 긴 것부터 빼야 "API 서버"의 "서버"만 남지 않는다
  const texts: string[] = []
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (element.closest('button[lang="ko"]') !== null) continue // 언어 단추는 바꿀 언어의 말로 읽힌다
    // 나뉜 마디("{count}개"처럼)를 이어 한 글자로 본다
    texts.push([...element.childNodes].map((node) => (node.nodeType === Node.TEXT_NODE ? node.textContent : ' ')).join(''))
    for (const name of ['aria-label', 'aria-description', 'aria-valuetext', 'title', 'placeholder', 'label']) texts.push(element.getAttribute(name) ?? '')
    if (element instanceof HTMLInputElement) texts.push(element.value)
  }
  return [...new Set(texts.map((text) => text.trim()))].filter((text) => hangul.test(longFirst.reduce((rest, name) => rest.replaceAll(name, ''), text)))
}
