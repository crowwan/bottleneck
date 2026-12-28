// 지금 언어(SPEC-021). React 도 브라우저도 모르는 작은 저장소다.
// - 글자를 만드는 함수는 부를 때 사전을 읽는다: elementWords().kinds.queue. 모듈 상수로 굳히지 않는다
// - 글자가 든 값을 들고 있는 저장소는 구독을 withLanguage 로 감싸고, 다시 구할지 정하는 값에 getLanguage() 를 넣는다(본: canvas/blockStore.ts)
// - 화면은 App 이 뿌리에서 구독해 다시 그린다. memo 안의 부품은 useLanguage 로 스스로 구독하고, useMemo 는 inLanguage 로 언어를 의존 값에 넣는다
// 무엇으로 여는가는 firstLanguage.ts, 고른 것을 적는 것은 chosenLanguage.ts
export type Language = 'ko' | 'en'

let current: Language = 'ko'
const listeners = new Set<() => void>()

export function getLanguage(): Language {
  return current
}

export function setLanguage(next: Language): void {
  if (next === current) return
  current = next
  for (const listener of [...listeners]) listener()
}

export function subscribeLanguage(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

// 단추로 바꿀 언어
export function otherLanguage(language: Language): Language {
  return language === 'ko' ? 'en' : 'ko'
}

// 두 언어의 사전 → 지금 언어의 사전을 읽는 함수
export function wordsOf<Words>(tables: Readonly<Record<Language, Words>>): () => Words {
  return () => tables[current]
}

// 저장소의 구독에 언어의 바뀜을 더한다. 멈춘 동안에는 계산의 알림이 없어, 이것이 없으면 앞 언어의 글자가 남는다
export function withLanguage(subscribe: (listener: () => void) => () => void): (listener: () => void) => () => void {
  return (listener) => {
    const stops = [subscribe(listener), subscribeLanguage(listener)]
    return () => stops.forEach((stop) => stop())
  }
}

// 그 언어로 글자를 만든다(만드는 동안만, 알리지 않는다). useMemo 안에서 쓰면 언어가 의존 값이 된다
export function inLanguage<Value>(language: Language, make: () => Value): Value {
  const before = current
  current = language
  try {
    return make()
  } finally {
    current = before
  }
}
