// 영어 화면에 남은 한국어를 모으는 도우미(SPEC-021 AC-5 · AC-9): 글자 · 고르는 줄 · 칸의 값 · 읽히는 이름 · 올리면 뜨는 title.
// 컴포넌트 테스트와 E2E(locator.evaluate)가 같이 쓴다. 브라우저로 넘어가는 함수라 밖의 것을 쓰지 않는다

export type LeftOut = {
  readonly skip?: string // 이 선택자에 드는 것과 그 안은 보지 않는다
  readonly except?: readonly string[] // 이 정규식에 맞는 글자는 보지 않는다
}

export function koreanLeft(root: Element, { skip, except = [] }: LeftOut = {}): string[] {
  const hangul = /[\u3130-\u318f\uac00-\ud7a3]/
  const texts: string[] = []
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (element.closest('button[lang="ko"]') !== null) continue // 언어 단추는 바꿀 언어의 말로 읽힌다
    if (skip !== undefined && element.closest(skip) !== null) continue
    // 나뉜 마디("{count}개"처럼)를 이어 한 글자로 본다
    texts.push([...element.childNodes].map((node) => (node.nodeType === Node.TEXT_NODE ? node.textContent : ' ')).join(''))
    for (const name of ['aria-label', 'aria-valuetext', 'title', 'placeholder']) texts.push(element.getAttribute(name) ?? '')
    if (element instanceof HTMLInputElement) texts.push(element.value)
  }
  return [...new Set(texts.map((text) => text.trim()))].filter((text) => hangul.test(text) && !except.some((pattern) => new RegExp(pattern).test(text)))
}

// 카드와 조각 안에 있지만 다른 사전이 옮기는 것. 그 사전이 들어오면 비워도 된다
// - 캔버스 쪽(#389): "지금"과 "그래프" 구역의 안, 클러스터의 이름과 수, 들어가기 단추, 리전 · 위치의 이름, Route 53 의 리전마다의 양과 지연, "메모리", 작은 그래프
// - 알아보기(#391): 묶음 "알아보기"와 그 창을 여는 단추
export const OTHERS_IN_PIECES: LeftOut = {
  skip: [
    '[aria-label="Current values"] > *',
    '[aria-label="Graph"] > *',
    '.panel-route > *',
    '.panel-route-latency',
    '.mini-graph',
    '.card-body > .panel-fold',
    '.panel-learn-button',
  ].join(', '),
  except: ['^(한국|일본|미국 동부|유럽 중부)$', '^(Make )?(서울|버지니아)', 'EKS 클러스터$', '^Deployment \\d+개', '메모리 [\\d,]+Mi', '^리전 사이 ', '공개 측정값이라'],
}
